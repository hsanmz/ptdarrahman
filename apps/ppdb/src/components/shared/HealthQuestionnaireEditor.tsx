import React from 'react'
import { Input, Label, Textarea } from '@/components/ui'
import type { HealthIdentificationData } from '@/types/ppdb'

export const DIAGNOSED_CONDITIONS_OPTIONS = [
  'Asma',
  'Diabetes',
  'Epilepsi',
  'Penyakit jantung',
  'Hipertensi',
  'TBC',
  'Lainnya',
]

export const ALLERGY_OPTIONS = ['Makanan', 'Obat-obatan', 'Debu', 'Lainnya']

export const DEFAULT_HEALTH_DATA: HealthIdentificationData = {
  chronic_disease: false,
  chronic_disease_description: '',
  diagnosed_conditions: [],
  diagnosed_conditions_other: '',
  diagnosed_conditions_description: '',
  allergies: false,
  allergy_types: [],
  allergy_other: '',
  allergy_description: '',
  regular_medication: false,
  regular_medication_description: '',
  physical_limitation: false,
  physical_limitation_description: '',
  hospitalization_history: false,
  hospitalization_history_description: '',
  special_needs: false,
  special_needs_description: '',
  emergency_contact_name: '',
  emergency_contact_relation: '',
  emergency_contact_phone: '',
  health_declaration_confirmed: true,
}

export function parseHealthFormForEdit(raw?: string | null): HealthIdentificationData {
  if (!raw || typeof raw !== 'string') return { ...DEFAULT_HEALTH_DATA }
  const trimmed = raw.trim()
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return { ...DEFAULT_HEALTH_DATA }
  try {
    const parsed = JSON.parse(trimmed)
    if (typeof parsed === 'object' && parsed !== null) {
      return {
        ...DEFAULT_HEALTH_DATA,
        ...parsed,
        diagnosed_conditions: Array.isArray(parsed.diagnosed_conditions) ? parsed.diagnosed_conditions : [],
        allergy_types: Array.isArray(parsed.allergy_types) ? parsed.allergy_types : [],
        chronic_disease_description: parsed.chronic_disease_description || '',
        diagnosed_conditions_other: parsed.diagnosed_conditions_other || '',
        diagnosed_conditions_description: parsed.diagnosed_conditions_description || '',
        allergy_other: parsed.allergy_other || '',
        allergy_description: parsed.allergy_description || '',
        regular_medication_description: parsed.regular_medication_description || '',
        physical_limitation_description: parsed.physical_limitation_description || '',
        hospitalization_history_description: parsed.hospitalization_history_description || '',
        special_needs_description: parsed.special_needs_description || '',
        emergency_contact_name: parsed.emergency_contact_name || '',
        emergency_contact_relation: parsed.emergency_contact_relation || '',
        emergency_contact_phone: parsed.emergency_contact_phone || '',
        health_declaration_confirmed:
          typeof parsed.health_declaration_confirmed === 'boolean' ? parsed.health_declaration_confirmed : true,
      }
    }
  } catch {
    // fallback default
  }
  return { ...DEFAULT_HEALTH_DATA }
}

interface Props {
  value: HealthIdentificationData
  onChange: (next: HealthIdentificationData) => void
  disabled?: boolean
}

function YesNoField({
  number,
  label,
  checked,
  description,
  placeholder,
  disabled,
  onToggle,
  onDescriptionChange,
}: {
  number: number
  label: string
  checked: boolean
  description: string
  placeholder: string
  disabled?: boolean
  onToggle: (val: boolean) => void
  onDescriptionChange: (val: string) => void
}) {
  return (
    <div className="rounded-lg border border-border/70 p-3.5 space-y-2.5 bg-background">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <Label className="text-xs font-semibold text-foreground leading-relaxed">
          {number}. {label}
        </Label>
        <div className="flex items-center gap-2 shrink-0">
          {[true, false].map((opt) => (
            <button
              key={String(opt)}
              type="button"
              disabled={disabled}
              onClick={() => onToggle(opt)}
              className={`px-3 py-1 rounded-md text-xs font-medium border transition-colors ${
                checked === opt
                  ? opt
                    ? 'bg-rose-50 border-rose-500 text-rose-800 font-semibold'
                    : 'bg-emerald-50 border-emerald-500 text-emerald-800 font-semibold'
                  : 'bg-background border-border text-muted-foreground hover:bg-muted/40'
              } disabled:opacity-60`}
            >
              {opt ? 'Ya' : 'Tidak'}
            </button>
          ))}
        </div>
      </div>
      {checked && (
        <Textarea
          value={description}
          disabled={disabled}
          onChange={(e) => onDescriptionChange(e.target.value)}
          placeholder={placeholder}
          rows={2}
          className="text-xs"
        />
      )}
    </div>
  )
}

export const HealthQuestionnaireEditor: React.FC<Props> = ({ value, onChange, disabled }) => {
  const toggleArrayItem = (arr: string[], item: string) =>
    arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item]

  return (
    <div className="space-y-3">
      {/* 1. Penyakit Kronis */}
      <YesNoField
        number={1}
        label="Apakah calon santri memiliki riwayat penyakit kronis atau menahun?"
        checked={value.chronic_disease}
        description={value.chronic_disease_description || ''}
        placeholder="Jelaskan jenis penyakit kronis, sejak kapan, dan penanganannya..."
        disabled={disabled}
        onToggle={(val) =>
          onChange({
            ...value,
            chronic_disease: val,
            chronic_disease_description: val ? value.chronic_disease_description : '',
          })
        }
        onDescriptionChange={(val) => onChange({ ...value, chronic_disease_description: val })}
      />

      {/* 2. Diagnosis Tertentu */}
      <div className="rounded-lg border border-border/70 p-3.5 space-y-2.5 bg-background">
        <Label className="text-xs font-semibold text-foreground block">
          2. Apakah pernah didiagnosis memiliki kondisi berikut? (Centang jika ada)
        </Label>
        <div className="flex flex-wrap gap-2">
          {DIAGNOSED_CONDITIONS_OPTIONS.map((cond) => {
            const active = value.diagnosed_conditions.includes(cond)
            return (
              <button
                key={cond}
                type="button"
                disabled={disabled}
                onClick={() => {
                  const next = toggleArrayItem(value.diagnosed_conditions, cond)
                  onChange({
                    ...value,
                    diagnosed_conditions: next,
                    diagnosed_conditions_other: next.includes('Lainnya') ? value.diagnosed_conditions_other : '',
                  })
                }}
                className={`px-2.5 py-1 rounded-md text-xs border transition-colors ${
                  active
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-800 font-semibold'
                    : 'bg-background border-border text-muted-foreground hover:bg-muted/40'
                } disabled:opacity-60`}
              >
                {cond}
              </button>
            )
          })}
        </div>
        {value.diagnosed_conditions.includes('Lainnya') && (
          <Input
            value={value.diagnosed_conditions_other || ''}
            disabled={disabled}
            onChange={(e) => onChange({ ...value, diagnosed_conditions_other: e.target.value })}
            placeholder="Sebutkan diagnosis lainnya..."
            className="text-xs"
          />
        )}
        <Textarea
          value={value.diagnosed_conditions_description || ''}
          disabled={disabled}
          onChange={(e) => onChange({ ...value, diagnosed_conditions_description: e.target.value })}
          placeholder="Keterangan tambahan kondisi (opsional)..."
          rows={2}
          className="text-xs"
        />
      </div>

      {/* 3. Alergi */}
      <div className="rounded-lg border border-border/70 p-3.5 space-y-2.5 bg-background">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <Label className="text-xs font-semibold text-foreground">
            3. Apakah calon santri memiliki riwayat alergi?
          </Label>
          <div className="flex items-center gap-2 shrink-0">
            {[true, false].map((opt) => (
              <button
                key={String(opt)}
                type="button"
                disabled={disabled}
                onClick={() =>
                  onChange({
                    ...value,
                    allergies: opt,
                    allergy_types: opt ? value.allergy_types : [],
                    allergy_other: opt ? value.allergy_other : '',
                    allergy_description: opt ? value.allergy_description : '',
                  })
                }
                className={`px-3 py-1 rounded-md text-xs font-medium border transition-colors ${
                  value.allergies === opt
                    ? opt
                      ? 'bg-rose-50 border-rose-500 text-rose-800 font-semibold'
                      : 'bg-emerald-50 border-emerald-500 text-emerald-800 font-semibold'
                    : 'bg-background border-border text-muted-foreground hover:bg-muted/40'
                } disabled:opacity-60`}
              >
                {opt ? 'Ya' : 'Tidak'}
              </button>
            ))}
          </div>
        </div>
        {value.allergies && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              {ALLERGY_OPTIONS.map((al) => {
                const active = value.allergy_types.includes(al)
                return (
                  <button
                    key={al}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      const next = toggleArrayItem(value.allergy_types, al)
                      onChange({
                        ...value,
                        allergy_types: next,
                        allergy_other: next.includes('Lainnya') ? value.allergy_other : '',
                      })
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs border transition-colors ${
                      active
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-800 font-semibold'
                        : 'bg-background border-border text-muted-foreground hover:bg-muted/40'
                    } disabled:opacity-60`}
                  >
                    {al}
                  </button>
                )
              })}
            </div>
            {value.allergy_types.includes('Lainnya') && (
              <Input
                value={value.allergy_other || ''}
                disabled={disabled}
                onChange={(e) => onChange({ ...value, allergy_other: e.target.value })}
                placeholder="Sebutkan alergi lainnya..."
                className="text-xs"
              />
            )}
            <Textarea
              value={value.allergy_description || ''}
              disabled={disabled}
              onChange={(e) => onChange({ ...value, allergy_description: e.target.value })}
              placeholder="Detail pemicu alergi & reaksi yang muncul..."
              rows={2}
              className="text-xs"
            />
          </div>
        )}
      </div>

      {/* 4. Pengobatan Rutin */}
      <YesNoField
        number={4}
        label="Apakah calon santri sedang menjalani pengobatan rutin?"
        checked={value.regular_medication}
        description={value.regular_medication_description || ''}
        placeholder="Sebutkan nama obat, dosis, dan jadwal konsumsi..."
        disabled={disabled}
        onToggle={(val) =>
          onChange({
            ...value,
            regular_medication: val,
            regular_medication_description: val ? value.regular_medication_description : '',
          })
        }
        onDescriptionChange={(val) => onChange({ ...value, regular_medication_description: val })}
      />

      {/* 5. Keterbatasan Fisik */}
      <YesNoField
        number={5}
        label="Apakah terdapat keterbatasan fisik atau pantangan aktivitas berat?"
        checked={value.physical_limitation}
        description={value.physical_limitation_description || ''}
        placeholder="Jelaskan keterbatasan fisik / aktivitas yang perlu diperhatikan..."
        disabled={disabled}
        onToggle={(val) =>
          onChange({
            ...value,
            physical_limitation: val,
            physical_limitation_description: val ? value.physical_limitation_description : '',
          })
        }
        onDescriptionChange={(val) => onChange({ ...value, physical_limitation_description: val })}
      />

      {/* 6. Rawat Inap 2 Tahun Terakhir */}
      <YesNoField
        number={6}
        label="Apakah pernah dirawat inap di rumah sakit dalam 2 tahun terakhir?"
        checked={value.hospitalization_history}
        description={value.hospitalization_history_description || ''}
        placeholder="Jelaskan penyebab, waktu, dan kondisi saat ini..."
        disabled={disabled}
        onToggle={(val) =>
          onChange({
            ...value,
            hospitalization_history: val,
            hospitalization_history_description: val ? value.hospitalization_history_description : '',
          })
        }
        onDescriptionChange={(val) => onChange({ ...value, hospitalization_history_description: val })}
      />

      {/* 7. Kebutuhan Khusus Belajar */}
      <YesNoField
        number={7}
        label="Apakah memiliki kebutuhan khusus dalam belajar atau pendampingan?"
        checked={value.special_needs}
        description={value.special_needs_description || ''}
        placeholder="Jelaskan kebutuhan pendampingan khusus..."
        disabled={disabled}
        onToggle={(val) =>
          onChange({
            ...value,
            special_needs: val,
            special_needs_description: val ? value.special_needs_description : '',
          })
        }
        onDescriptionChange={(val) => onChange({ ...value, special_needs_description: val })}
      />

      {/* 8-10. Kontak Darurat */}
      <div className="rounded-lg border border-border/70 p-3.5 space-y-3 bg-background">
        <Label className="text-xs font-semibold text-foreground block">
          8–10. Kontak Darurat Kesehatan
        </Label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">8. Nama Kontak Darurat</Label>
            <Input
              value={value.emergency_contact_name}
              disabled={disabled}
              onChange={(e) => onChange({ ...value, emergency_contact_name: e.target.value })}
              placeholder="Nama lengkap"
              className="text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">9. Hubungan</Label>
            <Input
              value={value.emergency_contact_relation}
              disabled={disabled}
              onChange={(e) => onChange({ ...value, emergency_contact_relation: e.target.value })}
              placeholder="Misal: Ayah / Ibu / Paman"
              className="text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">10. No. HP / WA Darurat</Label>
            <Input
              value={value.emergency_contact_phone}
              disabled={disabled}
              onChange={(e) => onChange({ ...value, emergency_contact_phone: e.target.value })}
              placeholder="08xxxxxxxxxx"
              className="text-xs"
            />
          </div>
        </div>
      </div>

      {/* Konfirmasi */}
      <label className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 text-xs text-slate-700 cursor-pointer">
        <input
          type="checkbox"
          disabled={disabled}
          checked={value.health_declaration_confirmed}
          onChange={(e) => onChange({ ...value, health_declaration_confirmed: e.target.checked })}
          className="mt-0.5 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
        />
        <span>
          Saya menyatakan bahwa seluruh informasi kesehatan di atas diisi dengan jujur dan sebenar-benarnya untuk kepentingan keselamatan dan penanganan darurat calon santri.
        </span>
      </label>
    </div>
  )
}
