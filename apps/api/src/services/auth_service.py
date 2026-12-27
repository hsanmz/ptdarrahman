import hashlib
import json
import logging
import secrets
import uuid
from datetime import datetime, timedelta
from typing import Any, cast
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError

from src.core.cache import invalidate_user_cache
from src.core.config import settings
from src.core.security import (
    create_access_token,
    generate_refresh_token,
    hash_password,
    hash_refresh_token,
    verify_password,
)
from src.models.auth import RefreshToken, Role, User
from src.repositories.auth_repository import AuthRepository

logger = logging.getLogger("ptdarrahman.auth")

LOCKOUT_THRESHOLD = 5
LOCKOUT_MINUTES = 15
FAKE_HASH = "$2b$12$LJ3m4ys3Lk0TSwHnbfOMiOXPm1QlFZqFOBmH39JcGpGtI7qJkGzS"
WIB = ZoneInfo("Asia/Jakarta")


class AuthService:
    def __init__(self, repository: AuthRepository):
        self.repository = repository

    def request_account_recovery(self, identifier: str) -> dict[str, str]:
        """Send a short lived WhatsApp OTP without disclosing account existence."""
        from src.core.cache import get_redis
        from src.core.notif_service import send_custom_notifications

        neutral = {
            "message": (
                "Jika akun cocok, kode verifikasi akan dikirim ke WhatsApp terdaftar."
            )
        }
        user = self.repository.get_user_by_username_or_email(identifier.strip())
        if (
            not user
            or user.user_type == "applicant"
            or not user.is_active
            or not user.phone
        ):
            return neutral
        redis = get_redis()
        if redis is None:
            return neutral
        code = f"{secrets.randbelow(1_000_000):06d}"
        key = (
            "account_recovery:"
            + hashlib.sha256(identifier.strip().lower().encode()).hexdigest()
        )
        try:
            redis.setex(
                key, 600, f"{user.id}:{hashlib.sha256(code.encode()).hexdigest()}"
            )
            send_custom_notifications(
                [user.id],
                "whatsapp",
                "Kode pemulihan akun",
                f"Kode verifikasi pemulihan akun Anda: {code}. "
                "Kode berlaku 10 menit. Jangan bagikan kode ini kepada siapa pun.",
                "account_recovery_otp",
            )
        except Exception:
            logger.exception("Could not queue account recovery OTP")
        return neutral

    def verify_account_recovery(self, identifier: str, code: str) -> dict[str, str]:
        from src.core.cache import get_redis
        from src.core.notif_service import send_custom_notifications

        redis = get_redis()
        key = (
            "account_recovery:"
            + hashlib.sha256(identifier.strip().lower().encode()).hexdigest()
        )
        if redis is None:
            raise HTTPException(503, "Layanan pemulihan sementara tidak tersedia")
        try:
            saved = cast(Any, redis.get(key))
            if not saved:
                raise ValueError("expired")
            user_id, code_hash = saved.split(":", 1)
            if not secrets.compare_digest(
                code_hash, hashlib.sha256(code.encode()).hexdigest()
            ):
                raise ValueError("invalid")
            user = self.repository.get_user_by_id(user_id)
            if not user or user.user_type == "applicant" or not user.phone:
                raise ValueError("invalid")
            password = secrets.token_urlsafe(9)
            user.password_hash = hash_password(password)
            user.updated_at = datetime.now(WIB)
            self.repository.db.query(RefreshToken).filter(
                RefreshToken.user_id == user.id
            ).delete(synchronize_session=False)
            self.repository.update_user(user)
            invalidate_user_cache(user.id)
            redis.delete(key)
            send_custom_notifications(
                [user.id],
                "whatsapp",
                "Kredensial akun",
                f"Pemulihan akun berhasil. Username: {user.username}\n"
                f"Password sementara: {password}\n"
                "Segera masuk dan ganti password Anda.",
                "account_recovery_credentials",
            )
            return {
                "message": (
                    "Verifikasi berhasil. Kredensial telah dikirim ke WhatsApp "
                    "terdaftar."
                )
            }
        except ValueError as exc:
            raise HTTPException(400, "Kode verifikasi salah atau kedaluwarsa") from exc

    def _coerce_dt(self, value):
        if not value:
            return None
        try:
            if isinstance(value, str):
                return datetime.fromisoformat(value.replace("Z", "+00:00"))
            if isinstance(value, datetime):
                return value.replace(tzinfo=WIB) if value.tzinfo is None else value
        except ValueError:
            return None
        return None

    def _serialize_user(self, user) -> dict:
        role_id = user.role_id
        role_name = ""
        role_permissions: dict[str, Any] = {}
        is_superadmin = False

        if role_id:
            role = self.repository.get_role_by_id(role_id)
            if role:
                role_name = role.name
                raw = role.permissions
                if raw:
                    if isinstance(raw, str):
                        try:
                            parsed = json.loads(raw)
                            if isinstance(parsed, dict):
                                role_permissions = parsed
                        except json.JSONDecodeError:
                            pass
                    elif isinstance(raw, dict):
                        role_permissions = raw
                is_superadmin = bool(role.is_superadmin)

        is_sa = is_superadmin or user.user_type == "superadmin"
        page_keys, crud_keys = self.repository.get_page_and_crud_permissions(user.id)

        # Default permissions when not explicitly restricted:
        if is_sa:
            from src.core.database import execute_raw

            all_pages = execute_raw("SELECT `key`, has_crud FROM pages")
            page_keys = [p["key"] for p in all_pages]
            crud_keys = [p["key"] for p in all_pages if p.get("has_crud")]
        elif not page_keys and role_permissions:
            allowed_mods = [k for k, v in role_permissions.items() if v and v != "none"]
            if allowed_mods:
                from src.core.database import execute_raw

                mod_params = {f"mod_{idx}": mod for idx, mod in enumerate(allowed_mods)}
                mod_clause = ", ".join(f":{key}" for key in mod_params)
                mod_pages = execute_raw(
                    f"SELECT p.`key`, p.has_crud FROM pages p "
                    f"JOIN modules m ON p.module_id = m.id "
                    f"WHERE m.`key` IN ({mod_clause})",
                    mod_params,
                )
                page_keys = [p["key"] for p in mod_pages]
                crud_keys = [p["key"] for p in mod_pages if p.get("has_crud")]

        # /dashboard is always granted by default if user has access to ppdb
        if ("ppdb" in role_permissions or is_sa) and "dashboard" not in page_keys:
            page_keys.append("dashboard")

        # Company profile modules: ensure all 15 tabs are available for AdminCP / CP CRUD / superadmin
        cp_perm = role_permissions.get("companyprofile")
        if cp_perm == "crud" or role_name == "AdminCP" or is_sa:
            cp_all_pages = [
                "hero", "ppdb", "news", "programs", "facilities", "staff",
                "about", "faq", "leadership", "achievements", "gallery",
                "testimonials", "social", "contact", "settings",
            ]
            for p in cp_all_pages:
                if p not in page_keys:
                    page_keys.append(p)
                if p not in crud_keys:
                    crud_keys.append(p)
        elif cp_perm in ("view", "read"):
            cp_all_pages = [
                "hero", "ppdb", "news", "programs", "facilities", "staff",
                "about", "faq", "leadership", "achievements", "gallery",
                "testimonials", "social", "contact", "settings",
            ]
            for p in cp_all_pages:
                if p not in page_keys:
                    page_keys.append(p)

        payment_status = None
        payment_deadline = None
        if user.user_type == "applicant":
            applicant = self.repository.get_applicant_by_user_id(user.id)
            if applicant:
                payment_status = applicant.payment_status
                deadline = applicant.payment_deadline
                if deadline:
                    payment_deadline = (
                        deadline
                        if isinstance(deadline, str)
                        else deadline.strftime("%Y-%m-%d %H:%M:%S")
                    )

        return {
            "id": user.id,
            "username": user.username,
            "email": user.email or "",
            "phone": user.phone or "",
            "full_name": user.full_name or "",
            "avatar_url": user.avatar_url or "",
            "role_id": role_id,
            "role_name": role_name,
            "permissions": role_permissions,
            "page_permissions": page_keys,
            "crud_permissions": crud_keys,
            "user_type": user.user_type or "admin",
            "is_superadmin": is_sa,
            "is_active": user.is_active,
            "created_at": (user.created_at.isoformat() if user.created_at else None),
            "last_login_at": (
                user.last_login_at.isoformat() if user.last_login_at else None
            ),
            "login_denied": False,
            "payment_status": payment_status,
            "payment_deadline": payment_deadline,
        }

    def login(
        self, username: str, password: str, context: dict[str, str] | None = None
    ) -> dict:
        user = self.repository.get_user_by_username_or_email(username)
        if not user:
            # Cegah account enumeration & timing attack: jalankan verifikasi terhadap hash tiruan
            verify_password(password, FAKE_HASH)
            raise HTTPException(401, "Username atau password salah")

        if not user.is_active:
            raise HTTPException(403, "User is inactive")

        locked_until = user.locked_until
        if locked_until:
            locked_dt = self._coerce_dt(locked_until)
            if locked_dt and locked_dt > datetime.now(WIB):
                remaining = max(
                    1, int((locked_dt - datetime.now(WIB)).total_seconds() / 60)
                )
                raise HTTPException(
                    429, f"Account locked. Try again in {remaining} minute(s)"
                )

        stored_hash = user.password_hash
        if not isinstance(stored_hash, str) or not stored_hash.startswith("$2"):
            stored_hash = FAKE_HASH

        if not verify_password(password, stored_hash):
            attempts = (user.failed_login_attempts or 0) + 1
            if attempts >= LOCKOUT_THRESHOLD:
                user.failed_login_attempts = attempts
                user.locked_until = datetime.now(WIB) + timedelta(
                    minutes=LOCKOUT_MINUTES
                )
                self.repository.update_user(user)
                raise HTTPException(
                    429,
                    f"Account locked due to {LOCKOUT_THRESHOLD} failed attempts. "
                    f"Try again in {LOCKOUT_MINUTES} minute(s)",
                )

            user.failed_login_attempts = attempts
            self.repository.update_user(user)
            raise HTTPException(401, "Username atau password salah")

        ctx = context or {}
        # Validasi module access: user_type=admin/applicant dengan role yang
        # seluruh module-nya = "none" tidak boleh login sama sekali.
        # Superadmin (user_type="superadmin" atau role.is_superadmin=True)
        # SELALU bypass pengecekan ini.
        is_super_role = False
        if user.user_type != "superadmin":
            role = (
                self.repository.get_role_by_id(user.role_id) if user.role_id else None
            )
            is_super_role = bool(role and role.is_superadmin) if role else False
            if ctx.get("app") == "superadmin" and not is_super_role:
                raise HTTPException(
                    403,
                    "Akses ditolak. Hanya superadmin yang diizinkan.",
                )
            if not is_super_role:
                if user.user_type == "applicant":
                    # Applicant: role Pendaftar bawaan — selalu diizinkan masuk
                    pass
                else:
                    # Admin biasa: cek apakah semua module di permissions = "none"
                    permissions: dict = {}
                    if role:
                        raw = role.permissions
                        if isinstance(raw, str):
                            try:
                                parsed = json.loads(raw)
                                if isinstance(parsed, dict):
                                    permissions = parsed
                            except json.JSONDecodeError:
                                pass
                        elif isinstance(raw, dict):
                            permissions = raw
                    # Jika role tidak punya permissions sama sekali ATAU
                    # semua nilai = "none", blokir login
                    all_none = not permissions or all(
                        v == "none" for v in permissions.values()
                    )
                    if all_none:
                        raise HTTPException(
                            403,
                            "module_disabled: Akses ditolak — semua modul "
                            "dinonaktifkan oleh superadmin. "
                            "Hubungi superadmin untuk mengaktifkan akses.",
                        )

        user.last_login_at = datetime.now(WIB)
        user.failed_login_attempts = 0
        user.locked_until = None
        self.repository.update_user(user)

        raw_refresh, refresh_hash, refresh_expires = generate_refresh_token()
        now = datetime.now(WIB)
        device_id = (ctx.get("device_id") or "").strip()[:64] or None
        app_name = (ctx.get("app") or "").strip().lower()[:50] or None

        rt = RefreshToken(
            id=str(uuid.uuid4()),
            user_id=user.id,
            token_hash=refresh_hash,
            expires_at=refresh_expires,
            revoked=False,
            created_at=now,
            user_agent=ctx.get("user_agent") or None,
            ip_address=ctx.get("ip_address") or None,
            app=app_name,
            device_id=device_id,
            last_seen_at=now,
        )
        self.repository.create_refresh_token(rt)
        self._enforce_session_limits(
            user.id,
            app=app_name,
            device_id=device_id,
            keep_session_id=rt.id,
        )
        self.cleanup_expired_sessions(user.id)

        access_token = create_access_token({"sub": user.id, "sid": rt.id})

        return {
            "access_token": access_token,
            "refresh_token": raw_refresh,
            "token_type": "bearer",
            "user": self._serialize_user(user),
        }

    def refresh(
        self, refresh_token_str: str, context: dict[str, str] | None = None
    ) -> dict:
        token_hash = hash_refresh_token(refresh_token_str)
        stored = self.repository.get_refresh_token(token_hash)
        if not stored or stored.revoked:
            ctx = context or {}
            logger.warning(
                "Refresh rejected: invalid or revoked token (app=%s, found=%s, revoked=%s, hash_prefix=%s)",
                ctx.get("app") or "-",
                bool(stored),
                bool(stored.revoked) if stored else False,
                token_hash[:8],
            )
            raise HTTPException(401, "Invalid refresh token")

        now = datetime.now(WIB)
        expires = stored.expires_at
        expires_dt = self._coerce_dt(expires) if expires else None
        if expires_dt and expires_dt < now:
            logger.warning(
                "Refresh rejected: token expired (sid=%s, user_id=%s, expires_at=%s, now=%s)",
                stored.id,
                stored.user_id,
                expires_dt.isoformat(),
                now.isoformat(),
            )
            self.cleanup_expired_sessions(stored.user_id)
            raise HTTPException(401, "Refresh token expired")

        user = self.repository.get_user_by_id(stored.user_id)
        if not user or not user.is_active:
            logger.warning(
                "Refresh rejected: user missing or inactive (sid=%s, user_id=%s)",
                stored.id,
                stored.user_id,
            )
            raise HTTPException(401, "User not found or inactive")

        # Sliding idle expiry 7 hari: pertahankan refresh token & baris sesi
        # yang sama, geser last_seen_at dan expires_at ke now + 7 hari.
        # Pencabutan sesi tetap instan & permanen lewat logout / hapus sesi.
        ctx = context or {}
        sliding_max_age = settings.jwt_refresh_expiry_days * 24 * 60 * 60
        stored.last_seen_at = now
        stored.expires_at = now + timedelta(days=settings.jwt_refresh_expiry_days)
        if ctx.get("user_agent"):
            stored.user_agent = ctx["user_agent"]
        if ctx.get("ip_address"):
            stored.ip_address = ctx["ip_address"]
        if ctx.get("app"):
            stored.app = ctx["app"]
        if ctx.get("device_id") and not stored.device_id:
            stored.device_id = str(ctx["device_id"]).strip()[:64]
        try:
            self.repository.db.commit()
        except Exception:
            self.repository.db.rollback()
            logger.warning("Failed to update refresh session metadata (sid=%s)", stored.id)

        access_token = create_access_token({"sub": user.id, "sid": stored.id})

        return {
            "access_token": access_token,
            "refresh_token": refresh_token_str,
            "refresh_max_age": sliding_max_age,
            "token_type": "bearer",
            "user": self._serialize_user(user),
        }

    def _enforce_session_limits(
        self,
        user_id: str,
        *,
        app: str | None,
        device_id: str | None,
        keep_session_id: str,
    ) -> int:
        """Pastikan 1 browser = maksimal 1 sesi per aplikasi dan patuhi batas global."""
        if not user_id:
            return 0
        from src.core.cache import blacklist_session

        removed = 0
        ttl = settings.jwt_expiry_hours * 3600
        try:
            # 1. Dedupe browser + app yang sama (hapus permanen sesi lama).
            if device_id:
                app_norm = (app or "").strip().lower()
                same_device_rows = (
                    self.repository.db.query(RefreshToken)
                    .filter(
                        RefreshToken.user_id == user_id,
                        RefreshToken.device_id == device_id,
                        RefreshToken.id != keep_session_id,
                    )
                    .all()
                )
                for row in same_device_rows:
                    row_app = (row.app or "").strip().lower()
                    if row_app == app_norm:
                        blacklist_session(row.id, ttl_seconds=ttl)
                        self.repository.db.delete(row)
                        removed += 1
                if removed:
                    self.repository.db.commit()

            # 2. Batas maksimal sesi aktif per akun (hapus paling lama idle).
            max_sessions = max(1, int(settings.max_active_sessions_per_user))
            now = datetime.now(WIB)
            all_rows = (
                self.repository.db.query(RefreshToken)
                .filter(
                    RefreshToken.user_id == user_id,
                    RefreshToken.revoked.is_(False),
                    RefreshToken.expires_at > now,
                )
                .all()
            )
            if len(all_rows) > max_sessions:
                def _sort_key(row: RefreshToken) -> tuple[bool, datetime]:
                    dt = (
                        self._coerce_dt(row.last_seen_at)
                        or self._coerce_dt(row.created_at)
                        or now
                    )
                    return (row.id == keep_session_id, dt)

                all_rows.sort(key=_sort_key, reverse=True)
                excess = all_rows[max_sessions:]
                for row in excess:
                    if row.id == keep_session_id:
                        continue
                    blacklist_session(row.id, ttl_seconds=ttl)
                    self.repository.db.delete(row)
                    removed += 1
                if excess:
                    self.repository.db.commit()
        except Exception:
            self.repository.db.rollback()
            logger.debug("Could not enforce session limits for user=%s", user_id, exc_info=True)
        return removed

    def revoke_all_user_sessions(self, user_id: str) -> int:
        """Hapus permanen seluruh sesi perangkat milik user dan blacklist ID-nya."""
        if not user_id:
            return 0
        from src.core.cache import blacklist_session

        try:
            tokens = (
                self.repository.db.query(RefreshToken)
                .filter(RefreshToken.user_id == user_id)
                .all()
            )
            ttl = settings.jwt_expiry_hours * 3600
            for rt in tokens:
                blacklist_session(rt.id, ttl_seconds=ttl)
            deleted = (
                self.repository.db.query(RefreshToken)
                .filter(RefreshToken.user_id == user_id)
                .delete(synchronize_session=False)
            )
            self.repository.db.commit()
            return int(deleted or 0)
        except Exception:
            self.repository.db.rollback()
            return 0

    def logout(self, refresh_token_str: str) -> bool:
        if not refresh_token_str:
            return False
        token_hash = hash_refresh_token(refresh_token_str)
        stored = self.repository.get_refresh_token(token_hash)
        if stored:
            user_id = stored.user_id
            session_id = stored.id
            try:
                self.repository.db.delete(stored)
                self.repository.db.commit()
                if session_id:
                    from src.core.cache import blacklist_session

                    blacklist_session(
                        session_id, ttl_seconds=settings.jwt_expiry_hours * 3600
                    )
            except Exception:
                self.repository.db.rollback()
                return False
            if user_id:
                self.cleanup_expired_sessions(user_id)
            return True
        return False

    def get_me(self, user_dict: dict, *, touch: bool = True) -> dict:
        user = self.repository.get_user_by_id(user_dict["id"])
        if not user:
            raise HTTPException(status_code=404, detail="User not found")

        # Tandai sesi perangkat ini masih aktif & geser idle expiry (throttled).
        if touch:
            self.touch_session(user_dict.get("session_id"))
        return self._serialize_user(user)

    def touch_session(self, session_id: str | None) -> bool:
        """Perbarui `last_seen_at` & geser `expires_at` (sliding idle 7 hari).

        Return True jika `expires_at` ikut diperpanjang (throttled 1 jam)
        supaya router dapat ikut menyegarkan Max-Age cookie `refresh_token`.
        """
        if not session_id:
            return False
        try:
            rt = (
                self.repository.db.query(RefreshToken)
                .filter(RefreshToken.id == session_id)
                .first()
            )
            if not rt:
                return False
            now = datetime.now(WIB)
            target_expires = now + timedelta(days=settings.jwt_refresh_expiry_days)
            previous_seen = self._coerce_dt(rt.last_seen_at)
            previous_expires = self._coerce_dt(rt.expires_at)

            need_seen = not previous_seen or (now - previous_seen).total_seconds() >= 60
            need_extend = (
                not previous_expires
                or (target_expires - previous_expires).total_seconds() >= 3600
            )
            if not need_seen and not need_extend:
                return False

            if need_seen:
                rt.last_seen_at = now
            if need_extend:
                rt.expires_at = target_expires
            self.repository.db.commit()
            return need_extend
        except Exception:  # noqa: BLE001 - metadata sesi tidak boleh menggagalkan /me
            self.repository.db.rollback()
            logger.debug("Could not update session last_seen_at", exc_info=True)
            return False

    def cleanup_expired_sessions(self, user_id: str | None = None) -> int:
        """Hapus sesi kedaluwarsa atau yang sudah dicabut dari database.

        Tujuannya agar tabel sesi tidak menumpuk.
        """
        try:
            now = datetime.now(WIB)
            q = self.repository.db.query(RefreshToken).filter(
                (RefreshToken.revoked.is_(True)) | (RefreshToken.expires_at <= now)
            )
            if user_id:
                q = q.filter(RefreshToken.user_id == user_id)
            deleted = int(q.delete(synchronize_session=False))
            self.repository.db.commit()
            return deleted
        except Exception:
            self.repository.db.rollback()
            return 0

    def list_sessions(self, user_dict: dict) -> dict:
        """Daftar sesi perangkat yang masih aktif (belum logout/kedaluwarsa)."""
        from src.core.session_meta import serialize_session

        user_id = user_dict["id"]
        current_session_id = user_dict.get("session_id")
        now = datetime.now(WIB)

        # Bersihkan sesi kedaluwarsa atau yang sudah dicabut agar tidak
        # menumpuk di database
        self.cleanup_expired_sessions(user_id)

        rows = (
            self.repository.db.query(RefreshToken)
            .filter(
                RefreshToken.user_id == user_id,
                RefreshToken.revoked.is_(False),
                RefreshToken.expires_at > now,
            )
            .all()
        )

        def _sort_key(row: RefreshToken) -> datetime:
            return (
                self._coerce_dt(row.last_seen_at)
                or self._coerce_dt(row.created_at)
                or now
            )

        rows.sort(key=_sort_key, reverse=True)
        sessions = [
            serialize_session(
                row,
                user_type=user_dict.get("user_type"),
                current_session_id=current_session_id,
            )
            for row in rows
        ]
        # Sesi yang sedang dipakai selalu paling atas (sisanya urut terbaru).
        sessions.sort(key=lambda item: not item["is_current"])
        return {"sessions": sessions, "current_session_id": current_session_id}

    def revoke_session(self, user_dict: dict, session_id: str) -> dict:
        """Akhiri satu sesi perangkat lain. Sesi aktif saat ini tidak boleh."""
        if session_id == "others":
            return self.revoke_other_sessions(user_dict)
        user_id = user_dict["id"]
        if session_id and session_id == user_dict.get("session_id"):
            raise HTTPException(
                status_code=400,
                detail="Sesi yang sedang Anda gunakan tidak dapat diakhiri.",
            )
        self.revoke_session_by_id(user_id, session_id)
        return {"message": "Sesi berhasil diakhiri"}

    def revoke_other_sessions(self, user_dict: dict) -> dict:
        """Cabut seluruh sesi perangkat lain kecuali yang sedang aktif."""
        user_id = user_dict["id"]
        current_session_id = user_dict.get("session_id")
        q = self.repository.db.query(RefreshToken).filter(
            RefreshToken.user_id == user_id
        )
        if current_session_id:
            q = q.filter(RefreshToken.id != current_session_id)
        other_tokens = q.all()
        from src.core.cache import blacklist_session

        for rt in other_tokens:
            blacklist_session(rt.id, ttl_seconds=settings.jwt_expiry_hours * 3600)
            self.repository.db.delete(rt)
        self.repository.db.commit()
        return {"message": "Semua sesi lain berhasil diakhiri"}

    def revoke_session_by_id(self, user_id: str, session_id: str | None) -> None:
        """Cabut dan hapus satu sesi dari database agar tidak menumpuk."""
        if not session_id:
            return
        try:
            (
                self.repository.db.query(RefreshToken)
                .filter(RefreshToken.id == session_id, RefreshToken.user_id == user_id)
                .delete(synchronize_session=False)
            )
            self.repository.db.commit()
            from src.core.cache import blacklist_session

            blacklist_session(
                session_id, ttl_seconds=settings.jwt_expiry_hours * 3600
            )
        except Exception:
            self.repository.db.rollback()
        self.cleanup_expired_sessions(user_id)

    def update_profile(self, user_dict: dict, data: dict) -> dict:
        from src.core.security import verify_password

        user = self.repository.get_user_by_id(user_dict["id"])
        if not user:
            raise HTTPException(status_code=404, detail="User not found")

        original_username = user.username
        original_email = user.email or ""
        original_phone = user.phone or ""
        password_will_change = bool(data.get("new_password") or data.get("password"))

        username = data.get("username")
        if username is not None and username != user.username:
            existing = self.repository.get_user_by_username_or_email(username)
            if existing and existing.id != user.id:
                raise HTTPException(status_code=400, detail="Username already in use")
            user.username = username

        email = data.get("email")
        if email is not None and email != (user.email or ""):
            is_super = user_dict.get("user_type") == "superadmin" or bool(
                user_dict.get("is_superadmin")
            )
            if not is_super:
                raise HTTPException(
                    status_code=403, detail="Only superadmin can change email"
                )
            existing = self.repository.get_user_by_username_or_email(email)
            if existing and existing.id != user.id:
                raise HTTPException(status_code=400, detail="Email already in use")
            user.email = email

        if "phone" in data:
            user.phone = data["phone"]

        if data.get("full_name") is not None:
            user.full_name = data["full_name"]

        if data.get("avatar_url") is not None:
            user.avatar_url = data["avatar_url"]

        new_password = data.get("new_password") or data.get("password")
        if new_password:
            from src.core.security import validate_password

            if not data.get("old_password"):
                raise HTTPException(status_code=400, detail="Old password is required")
            if not verify_password(data["old_password"], user.password_hash):
                raise HTTPException(status_code=400, detail="Old password is incorrect")
            validate_password(new_password)
            user.password_hash = hash_password(new_password)

        if user.user_type == "applicant":
            applicant = self.repository.get_applicant_by_user_id(user.id)
            if applicant:
                if "phone" in data and data["phone"]:
                    applicant.phone = data["phone"]
                if data.get("full_name"):
                    applicant.full_name = data["full_name"]
                applicant.updated_at = datetime.now(WIB)

        self.repository.update_user(user)
        # Invalidate Redis cache after profile update
        invalidate_user_cache(user.id)

        if password_will_change:
            if user_dict.get("session_id"):
                self.revoke_other_sessions(user_dict)
            else:
                self.revoke_all_user_sessions(user.id)

        notifications: list[tuple[str, dict[str, Any]]] = []
        if (
            user.username != original_username
            or (user.email or "") != original_email
            or (user.phone or "") != original_phone
        ):
            notifications.append(("account_updated", {}))
        if password_will_change:
            notifications.append(("password_changed", {}))
        if notifications:
            try:
                from src.core.notif_service import send_notifications

                send_notifications(notifications, user.id)
            except Exception:
                logger.exception("Could not queue account profile change notice")

        return self._serialize_user(user)

    def register_applicant(
        self, data: dict, context: dict[str, str] | None = None
    ) -> dict:
        if self.repository.get_user_by_username_or_email(data["username"]):
            raise HTTPException(400, "Username already exists")
        if self.repository.get_user_by_username_or_email(data["email"]):
            raise HTTPException(400, "Email already exists")

        role = self.repository.db.query(Role).filter(Role.name == "Pendaftar").first()
        if not role:
            raise HTTPException(
                500, "Default applicant role not found. Run seed first."
            )

        user = User(
            id=str(uuid.uuid4()),
            username=data["username"],
            email=data["email"],
            full_name=data["full_name"],
            password_hash=hash_password(data["password"]),
            role_id=role.id,
            user_type="applicant",
            is_active=True,
            created_at=datetime.now(WIB),
            updated_at=datetime.now(WIB),
        )
        # I'll just use self.repository.db directly for simplicity here
        self.repository.db.add(user)
        self.repository.db.commit()
        self.repository.db.refresh(user)

        now = datetime.now(WIB)
        ctx = context or {}
        raw_refresh, refresh_hash, refresh_expires = generate_refresh_token()
        device_id = (ctx.get("device_id") or "").strip()[:64] or None
        app_name = (ctx.get("app") or "").strip().lower()[:50] or None
        rt = RefreshToken(
            id=str(uuid.uuid4()),
            user_id=user.id,
            token_hash=refresh_hash,
            expires_at=refresh_expires,
            revoked=False,
            created_at=now,
            user_agent=ctx.get("user_agent") or None,
            ip_address=ctx.get("ip_address") or None,
            app=app_name,
            device_id=device_id,
            last_seen_at=now,
        )
        self.repository.create_refresh_token(rt)
        self._enforce_session_limits(
            user.id,
            app=app_name,
            device_id=device_id,
            keep_session_id=rt.id,
        )

        access_token = create_access_token({"sub": user.id, "sid": rt.id})

        return {
            "access_token": access_token,
            "refresh_token": raw_refresh,
            "token_type": "bearer",
            "user": {
                "id": user.id,
                "username": user.username,
                "email": user.email or "",
                "full_name": user.full_name or "",
                "role_id": role.id,
                "role_name": role.name,
                "user_type": "applicant",
            },
        }

    def register_admin(self, data: dict) -> dict:
        if self.repository.get_user_by_username_or_email(data["username"]):
            raise HTTPException(400, "Username already exists")

        email = (data.get("email") or "").strip() or None
        if email and self.repository.get_user_by_username_or_email(email):
            raise HTTPException(400, "Email already exists")

        user = User(
            id=str(uuid.uuid4()),
            username=data["username"],
            email=email,
            password_hash=hash_password(data["password"]),
            role_id=(data.get("role_id") or "").strip() or None,
            user_type=data.get("user_type", "admin"),
            is_active=True,
            created_at=datetime.now(WIB),
            updated_at=datetime.now(WIB),
        )
        try:
            self.repository.db.add(user)
            self.repository.db.commit()
        except IntegrityError as exc:
            self.repository.db.rollback()
            raise HTTPException(400, "Username atau email sudah digunakan") from exc
        self.repository.db.refresh(user)

        now = datetime.now(WIB)
        raw_refresh, refresh_hash, refresh_expires = generate_refresh_token()
        rt = RefreshToken(
            id=str(uuid.uuid4()),
            user_id=user.id,
            token_hash=refresh_hash,
            expires_at=refresh_expires,
            revoked=False,
            created_at=now,
            last_seen_at=now,
        )
        self.repository.create_refresh_token(rt)

        token = create_access_token({"sub": user.id, "sid": rt.id})
        return {
            "access_token": token,
            "refresh_token": raw_refresh,
            "token_type": "bearer",
            "user": self._serialize_user(user),
        }

    def recover_applicant(self, nik: str, birth_date: str) -> dict:
        import string
        from datetime import date as date_type

        from src.core.notif_service import send_custom_notifications
        from src.models.ppdb import PPDBApplicant

        try:
            birth_day = date_type.fromisoformat((birth_date or "").strip())
        except ValueError as exc:
            raise HTTPException(
                400, "Format tanggal lahir tidak valid (YYYY-MM-DD)"
            ) from exc

        neutral_response = {
            "message": (
                "Jika data cocok, kredensial akan dikirim ke WhatsApp terdaftar."
            )
        }

        applicant = (
            self.repository.db.query(PPDBApplicant)
            .filter(
                PPDBApplicant.nik == (nik or "").strip(),
                PPDBApplicant.birth_date == birth_day,
            )
            .first()
        )

        if not applicant:
            return neutral_response

        user = self.repository.get_user_by_id(applicant.user_id)
        if not user or not user.is_active:
            return neutral_response
        phone = applicant.phone or user.phone
        if not phone:
            return neutral_response

        # Generate new password
        chars = string.ascii_letters + string.digits
        new_password = "".join(secrets.choice(chars) for _ in range(12))

        user.password_hash = hash_password(new_password)
        user.updated_at = datetime.now(WIB)
        self.repository.db.query(RefreshToken).filter(
            RefreshToken.user_id == user.id
        ).delete(synchronize_session=False)
        self.repository.db.commit()

        try:
            send_custom_notifications(
                [user.id],
                "whatsapp",
                "Kredensial akun PPDB",
                f"Pemulihan akun PPDB berhasil. Username: {user.username}\n"
                f"Password sementara: {new_password}\n"
                "Segera masuk dan ganti password Anda.",
                "account_recovery_credentials",
            )
        except Exception:
            logger.exception("Could not queue applicant recovery credentials")

        return {
            "message": (
                "Jika data cocok, kredensial akan dikirim ke WhatsApp terdaftar."
            )
        }
