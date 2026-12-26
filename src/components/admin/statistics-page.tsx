"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"

import { GlassCard } from "@/components/ui/GlassCard"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  clicksPer100Views,
  percentChange,
  type ClickSummary,
  type TrafficSummary,
} from "@/lib/analytics"
import { cn } from "@/lib/utils"

interface AnalyticsResponse {
  mode: "real" | "demo"
  days: 7 | 30 | 90
  traffic: TrafficSummary
  clicks: ClickSummary
  ideas: string[]
}

const RANGES = [7, 30, 90] as const

const LABELS: Record<string, string> = {
  direct: "Directo",
  search: "Buscadores",
  social: "Redes sociales",
  other: "Otros sitios",
  mobile: "Móvil",
  tablet: "Tableta",
  desktop: "Escritorio",
  demo: "Demo",
  contact: "Contacto",
  whatsapp: "WhatsApp",
  email: "Correo",
  phone: "Teléfono",
  calculator: "Calculadora",
  login: "Acceso admin",
  internal: "Enlaces internos",
  external: "Enlaces externos",
}

function label(name: string): string {
  return LABELS[name] ?? name
}

function changeText(current: number, previous: number): string {
  const change = percentChange(current, previous)
  if (change === null) return "sin periodo anterior comparable"
  if (change === 0) return "igual que el periodo anterior"
  return `${change > 0 ? "+" : ""}${change} % frente al periodo anterior`
}

function KpiCard({ title, value, detail }: { title: string; value: number | string; detail: string }) {
  return (
    <GlassCard className="p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</p>
      <p className="mt-2 text-3xl font-bold text-foreground">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
    </GlassCard>
  )
}

function Ranking({ title, rows }: { title: string; rows: { name: string; total: number }[] }) {
  const max = rows[0]?.total ?? 0
  return (
    <GlassCard className="p-4">
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">Sin datos en este periodo.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {rows.map((row) => (
            <li key={row.name}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-foreground">{label(row.name)}</span>
                <span className="shrink-0 font-medium text-foreground">{row.total}</span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-white/10" aria-hidden="true">
                <div
                  className="h-2 rounded-full bg-primary"
                  style={{ width: max > 0 ? `${Math.max(2, Math.round((row.total / max) * 100))}%` : "0%" }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </GlassCard>
  )
}

function DailyBars({ traffic, clicks }: { traffic: TrafficSummary; clicks: ClickSummary }) {
  const max = Math.max(1, ...traffic.series.map((point) => point.views))
  return (
    <GlassCard className="p-4">
      <h2 className="text-base font-semibold text-foreground">Páginas vistas por día</h2>
      <div className="mt-4 flex h-36 items-end gap-1" role="img" aria-label="Gráfico de barras de páginas vistas por día">
        {traffic.series.map((point, index) => (
          <div key={point.day} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1">
            <span className="text-[10px] text-muted-foreground">{point.views > 0 ? point.views : ""}</span>
            <div
              className="w-full rounded-t bg-primary"
              style={{ height: `${Math.max(2, Math.round((point.views / max) * 100))}%` }}
              title={`${point.day}: ${point.views} páginas vistas, ${point.visits} visitas, ${clicks.series[index]?.clicks ?? 0} clics`}
            />
            <span className="w-full truncate text-center text-[10px] text-muted-foreground">
              {point.day.slice(8)}/{point.day.slice(5, 7)}
            </span>
          </div>
        ))}
      </div>
    </GlassCard>
  )
}

export function StatisticsPage() {
  const router = useRouter()
  const [days, setDays] = useState<(typeof RANGES)[number]>(30)
  const [data, setData] = useState<AnalyticsResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(`/api/admin/analytics?days=${days}`, { cache: "no-store" })
        if (res.status === 401) {
          router.push("/admin/login")
          return
        }
        if (res.status === 403) {
          throw new Error("Tu rol no tiene acceso a las estadísticas.")
        }
        if (!res.ok) throw new Error("No se pudieron cargar las estadísticas.")
        const payload = (await res.json()) as AnalyticsResponse
        if (!cancelled) setData(payload)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "No se pudieron cargar las estadísticas.")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [days, router])

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Estadísticas</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Medición propia y agregada de visitas y clics. Solo cuentan las personas que aceptan las cookies
            analíticas; no se guardan IP ni identificadores y no interviene ningún tercero.
          </p>
        </div>
        {data?.mode === "demo" ? <Badge variant="outline">Modo demo · datos ficticios</Badge> : null}
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Periodo">
        {RANGES.map((range) => (
          <Button
            key={range}
            type="button"
            variant={days === range ? "default" : "outline"}
            aria-pressed={days === range}
            className={cn(days === range && "font-semibold")}
            onClick={() => setDays(range)}
          >
            {range} días
          </Button>
        ))}
      </div>

      {loading ? <p className="text-sm text-muted-foreground">Cargando estadísticas…</p> : null}
      {error ? (
        <GlassCard className="p-4">
          <p className="text-sm text-foreground" role="alert">{error}</p>
        </GlassCard>
      ) : null}

      {data && !loading ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              title="Visitas"
              value={data.traffic.totalVisits}
              detail={changeText(data.traffic.totalVisits, data.traffic.previousVisits)}
            />
            <KpiCard
              title="Páginas vistas"
              value={data.traffic.totalViews}
              detail={changeText(data.traffic.totalViews, data.traffic.previousViews)}
            />
            <KpiCard
              title="Clics"
              value={data.clicks.totalClicks}
              detail={changeText(data.clicks.totalClicks, data.clicks.previousClicks)}
            />
            <KpiCard
              title="Clics por 100 páginas"
              value={clicksPer100Views(data.clicks.totalClicks, data.traffic.totalViews)}
              detail="clics medidos por cada 100 páginas vistas"
            />
          </div>

          <DailyBars traffic={data.traffic} clicks={data.clicks} />

          <div className="grid gap-4 lg:grid-cols-2">
            <Ranking title="Páginas más vistas" rows={data.traffic.topPages} />
            <Ranking title="Clics por tipo" rows={data.clicks.byKind} />
            <Ranking title="Origen de las visitas" rows={data.traffic.referrers} />
            <Ranking title="Dispositivo" rows={data.traffic.devices} />
            <Ranking title="Páginas desde las que se hace clic" rows={data.clicks.bySource} />
            <Ranking title="Destinos más clicados" rows={data.clicks.byTarget} />
          </div>

          <GlassCard className="p-4">
            <h2 className="text-base font-semibold text-foreground">Qué controlar</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted-foreground">
              {data.ideas.map((idea) => (
                <li key={idea}>{idea}</li>
              ))}
            </ul>
          </GlassCard>
        </>
      ) : null}
    </div>
  )
}
