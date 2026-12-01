"use client"

import * as React from "react"
import { Check, ChevronsUpDown, Search, User, X } from "lucide-react"
import { useDebounce } from "@/hooks/use-debounce"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { employeeService, SimpleEmployee } from "@/services/employeeService"

interface EmployeeComboboxProps {
  value: string;
  onChange: (value: string) => void;
  onSelectEmployee?: (employee: SimpleEmployee | null) => void;
  fallbackLabel?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyPlaceholder?: string;
  disabled?: boolean;
}

const normalize = (text?: string | null): string =>
  (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

export function EmployeeCombobox({
  value,
  onChange,
  onSelectEmployee,
  fallbackLabel,
  placeholder = "Selecione um funcionário...",
  searchPlaceholder = "Buscar por nome, cargo ou matrícula...",
  emptyPlaceholder = "Nenhum funcionário encontrado.",
  disabled = false
}: EmployeeComboboxProps) {
  const [open, setOpen] = React.useState(false)
  const [allEmployees, setAllEmployees] = React.useState<SimpleEmployee[]>([])
  const [searchResults, setSearchResults] = React.useState<SimpleEmployee[] | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [searchTerm, setSearchTerm] = React.useState("")
  const debouncedSearchTerm = useDebounce(searchTerm, 250)
  const [selectedEmployee, setSelectedEmployee] = React.useState<SimpleEmployee | null>(null)
  const inputRef = React.useRef<HTMLInputElement>(null)

  // Carregar lista inicial de funcionários ao abrir
  React.useEffect(() => {
    if (!open) return
    setTimeout(() => inputRef.current?.focus(), 40)
    if (allEmployees.length > 0 || loading) return

    setLoading(true)
    employeeService.getSimpleEmployees()
      .then((list) => setAllEmployees(Array.isArray(list) ? list : []))
      .catch((err) => {
        console.error('Erro ao carregar funcionários:', err)
      })
      .finally(() => setLoading(false))
  }, [open])

  // Busca remota complementar quando o usuário digitar >= 2 caracteres
  React.useEffect(() => {
    const trimmed = debouncedSearchTerm.trim()
    if (trimmed.length < 2) {
      setSearchResults(null)
      return
    }

    let cancelled = false
    setLoading(true)
    employeeService.searchSimpleEmployees(trimmed)
      .then((list) => {
        if (!cancelled) {
          setSearchResults(Array.isArray(list) ? list : [])
        }
      })
      .catch((error) => {
        console.error('Erro ao buscar funcionários:', error)
        if (!cancelled) setSearchResults(null)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [debouncedSearchTerm])

  // Resolver funcionário selecionado quando `value` mudar externamente
  React.useEffect(() => {
    if (!value) {
      setSelectedEmployee(null)
      return
    }
    const alreadyLoaded =
      allEmployees.find((e) => e.id === value) ||
      searchResults?.find((e) => e.id === value)

    if (alreadyLoaded) {
      setSelectedEmployee(alreadyLoaded)
      return
    }

    if (selectedEmployee?.id === value) {
      return
    }

    // Se já temos fallbackLabel (ex: registro salvo com Driver.id), exibe sem disparar erro desnecessário,
    // mas tenta buscar o funcionário silenciosamente se existir
    let cancelled = false
    employeeService.getEmployeeById(value)
      .then((emp) => {
        if (!cancelled && emp) {
          const simple: SimpleEmployee = {
            id: emp.id,
            name: emp.name || emp.fullName || '',
            email: emp.email,
            phone: emp.phone,
            document: emp.document,
          } as SimpleEmployee
          setSelectedEmployee(simple)
          setAllEmployees((prev) => (prev.some((e) => e.id === simple.id) ? prev : [...prev, simple]))
        }
      })
      .catch(() => {
        // Silencioso: pode ser um Driver.id que já tem fallbackLabel
      })

    return () => {
      cancelled = true
    }
  }, [value, allEmployees, searchResults])

  // Combinar lista local filtrada + resultados da busca remota sem duplicar
  const visibleEmployees = React.useMemo(() => {
    const normQuery = normalize(searchTerm)
    const mergedMap = new Map<string, SimpleEmployee>()

    const sourceList = searchResults && searchResults.length > 0
      ? [...searchResults, ...allEmployees]
      : allEmployees

    for (const emp of sourceList) {
      if (!emp?.id) continue
      if (!mergedMap.has(emp.id)) {
        mergedMap.set(emp.id, emp)
      }
    }

    const combined = Array.from(mergedMap.values())
    if (!normQuery) {
      return combined.slice(0, 100)
    }

    const digitsQuery = searchTerm.replace(/\D/g, '')
    return combined
      .filter((emp) => {
        const hay = normalize(
          `${emp.name || ''} ${emp.positionName || ''} ${emp.unitName || ''} ${emp.registrationNumber || ''} ${emp.email || ''}`
        )
        if (hay.includes(normQuery)) return true
        if (digitsQuery.length >= 3) {
          const docDigits = ((emp as any).document || (emp as any).cpf || '').replace(/\D/g, '')
          const regDigits = (emp.registrationNumber || '').replace(/\D/g, '')
          if (docDigits.includes(digitsQuery) || regDigits.includes(digitsQuery)) return true
        }
        return false
      })
      .slice(0, 100)
  }, [allEmployees, searchResults, searchTerm])

  const effectiveSelected =
    (selectedEmployee && selectedEmployee.id === value ? selectedEmployee : null) ||
    allEmployees.find((emp) => emp.id === value) ||
    searchResults?.find((emp) => emp.id === value) ||
    null

  const displayLabel = effectiveSelected
    ? `${effectiveSelected.name}${effectiveSelected.positionName ? ` - ${effectiveSelected.positionName}` : ''}${effectiveSelected.unitName ? ` (${effectiveSelected.unitName})` : ''}`
    : fallbackLabel || ''

  const handleSelect = (emp: SimpleEmployee) => {
    setSelectedEmployee(emp)
    onChange(emp.id)
    onSelectEmployee?.(emp)
    setOpen(false)
    setSearchTerm("")
  }

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation()
    setSelectedEmployee(null)
    onChange("")
    onSelectEmployee?.(null)
  }

  return (
    <Popover open={open} onOpenChange={setOpen} modal={false}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className="w-full justify-between border border-gray-700/60 bg-gray-900/80 text-white hover:bg-gray-900 hover:border-gray-500 focus:border-seguranca-yellow transition-colors disabled:opacity-50 h-10 px-3"
        >
          <div className="flex items-center gap-2 min-w-0 flex-1 text-left">
            <User className="h-4 w-4 text-gray-400 shrink-0" />
            {displayLabel ? (
              <span className="truncate text-white font-medium">{displayLabel}</span>
            ) : (
              <span className="truncate text-gray-400 font-normal">{placeholder}</span>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0 ml-2">
            {value && !disabled && (
              <span
                role="button"
                tabIndex={-1}
                onClick={handleClear}
                className="p-0.5 rounded hover:bg-gray-700 text-gray-400 hover:text-white"
                title="Limpar seleção"
              >
                <X className="h-3.5 w-3.5" />
              </span>
            )}
            <ChevronsUpDown className="h-4 w-4 opacity-50" />
          </div>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={4}
        className="w-[var(--radix-popover-trigger-width)] min-w-[280px] p-0 bg-gray-900 border border-gray-700 z-[10090] shadow-2xl"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <div className="flex items-center border-b border-gray-700 px-3 py-2 bg-gray-950/60">
          <Search className="h-4 w-4 text-gray-400 mr-2 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full bg-transparent text-sm text-white placeholder:text-gray-500 outline-none"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm("")}
              className="text-gray-400 hover:text-white ml-1"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="max-h-64 overflow-y-auto p-1">
          {loading && visibleEmployees.length === 0 ? (
            <div className="p-4 text-center text-xs text-gray-400">
              Buscando funcionários...
            </div>
          ) : visibleEmployees.length === 0 ? (
            <div className="p-4 text-center text-xs text-gray-400">
              {emptyPlaceholder}
            </div>
          ) : (
            visibleEmployees.map((emp) => {
              const isSelected = value === emp.id
              return (
                <button
                  key={emp.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault()
                  }}
                  onClick={() => handleSelect(emp)}
                  className={cn(
                    "w-full flex items-start gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors cursor-pointer",
                    isSelected
                      ? "bg-blue-600/25 text-white"
                      : "text-gray-200 hover:bg-gray-800 hover:text-white"
                  )}
                >
                  <Check
                    className={cn(
                      "mt-0.5 h-4 w-4 shrink-0 text-emerald-400",
                      isSelected ? "opacity-100" : "opacity-0"
                    )}
                  />
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="font-medium truncate">{emp.name}</span>
                    {(emp.positionName || emp.unitName || emp.registrationNumber) && (
                      <span className="text-xs text-gray-400 truncate">
                        {[emp.positionName, emp.unitName, emp.registrationNumber].filter(Boolean).join(' • ')}
                      </span>
                    )}
                  </div>
                </button>
              )
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
