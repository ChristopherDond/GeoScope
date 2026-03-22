import { useEffect, useMemo, useRef, useState } from 'react'
import Globe from 'react-globe.gl'
import { extent } from 'd3-array'
import { geoCentroid } from 'd3-geo'
import './App.css'

const COUNTRIES_GEOJSON_URL =
  'https://raw.githubusercontent.com/holtzy/D3-graph-gallery/master/DATA/world.geojson'
const WORLD_BANK_BASE = 'https://api.worldbank.org/v2'
const GDP_INDICATOR = 'NY.GDP.MKTP.CD'
const POPULATION_INDICATOR = 'SP.POP.TOTL'
const DATA_YEAR = '2022'

function getIso3(feature) {
  const properties = feature?.properties ?? {}
  return (
    feature?.id ||
    properties.ISO_A3 ||
    properties.iso_a3 ||
    properties.ADM0_A3 ||
    properties.SOV_A3 ||
    properties.ISO3 ||
    properties.iso3 ||
    null
  )
}

function parseWorldBankResponse(payload) {
  if (!Array.isArray(payload) || payload.length < 2 || !Array.isArray(payload[1])) {
    return []
  }

  return payload[1]
    .filter((row) => row?.value != null && row?.countryiso3code && row.countryiso3code !== '')
    .map((row) => ({
      iso3: row.countryiso3code,
      countryName: row.country?.value ?? 'N/A',
      value: Number(row.value),
      year: row.date,
    }))
}

async function fetchWorldBankIndicator(indicator) {
  const response = await fetch(
    `${WORLD_BANK_BASE}/country/all/indicator/${indicator}?format=json&per_page=20000&date=${DATA_YEAR}`,
  )

  if (!response.ok) {
    throw new Error(`Falha ao carregar indicador ${indicator}`)
  }

  const payload = await response.json()
  return parseWorldBankResponse(payload)
}

function formatCompactNumber(value) {
  if (value == null || Number.isNaN(value)) return 'Sem dado'
  return new Intl.NumberFormat('pt-BR', {
    notation: 'compact',
    maximumFractionDigits: 2,
  }).format(value)
}

function formatCurrency(value) {
  if (value == null || Number.isNaN(value)) return 'Sem dado'
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
    maximumFractionDigits: 2,
  }).format(value)
}

function App() {
  const globeRef = useRef(null)
  const [countries, setCountries] = useState([])
  const [countryDataByIso, setCountryDataByIso] = useState({})
  const [selectedCountry, setSelectedCountry] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    const globeControls = globeRef.current?.controls()
    if (!globeControls) return
    globeControls.autoRotate = true
    globeControls.autoRotateSpeed = 0.4
    globeControls.enableDamping = true
    globeControls.dampingFactor = 0.05
    globeControls.minDistance = 160
    globeControls.maxDistance = 420
  }, [countries.length])

  useEffect(() => {
    let cancelled = false

    async function loadAllData() {
      setIsLoading(true)
      setError(null)

      try {
        const [geoResponse, gdpRows, populationRows] = await Promise.all([
          fetch(COUNTRIES_GEOJSON_URL),
          fetchWorldBankIndicator(GDP_INDICATOR),
          fetchWorldBankIndicator(POPULATION_INDICATOR),
        ])

        if (!geoResponse.ok) {
          throw new Error('Falha ao carregar fronteiras dos países.')
        }

        const geoJson = await geoResponse.json()
        const incomingCountries = Array.isArray(geoJson?.features) ? geoJson.features : []

        const gdpByIso = Object.fromEntries(gdpRows.map((item) => [item.iso3, item]))
        const populationByIso = Object.fromEntries(
          populationRows.map((item) => [item.iso3, item]),
        )

        const mergedData = {}
        incomingCountries.forEach((feature) => {
          const iso3 = getIso3(feature)
          if (!iso3 || iso3 === '-99') return

          const [lng, lat] = geoCentroid(feature)
          const gdp = gdpByIso[iso3]?.value ?? null
          const population = populationByIso[iso3]?.value ?? null
          const name =
            feature?.properties?.name ||
            gdpByIso[iso3]?.countryName ||
            populationByIso[iso3]?.countryName ||
            iso3

          mergedData[iso3] = { iso3, name, gdp, population, lat, lng }
        })

        if (cancelled) return
        setCountries(incomingCountries)
        setCountryDataByIso(mergedData)
      } catch (loadError) {
        if (cancelled) return
        setError(loadError.message ?? 'Erro ao carregar dados')
      } finally {
        if (!cancelled) {
          setIsLoading(false)
        }
      }
    }

    loadAllData()
    return () => {
      cancelled = true
    }
  }, [])

  const countriesWithValues = useMemo(
    () =>
      countries.filter((feature) => {
        const country = countryDataByIso[getIso3(feature)]
        return country?.gdp != null && country?.population != null
      }),
    [countries, countryDataByIso],
  )

  const gdpExtent = useMemo(() => {
    if (!countriesWithValues.length) return [0, 1]
    const values = countriesWithValues.map((feature) => countryDataByIso[getIso3(feature)].gdp)
    return extent(values)
  }, [countriesWithValues, countryDataByIso])

  const countryPoints = useMemo(
    () =>
      countriesWithValues
        .map((feature) => {
          const country = countryDataByIso[getIso3(feature)]
          return {
            ...country,
            weight: Math.max(1, Math.round(Math.log10(country.population) * 2)),
          }
        })
        .filter((item) => Number.isFinite(item.lat) && Number.isFinite(item.lng)),
    [countriesWithValues, countryDataByIso],
  )

  const heatmapPoints = useMemo(
    () =>
      countryPoints.flatMap((point) =>
        Array.from({ length: point.weight }, () => ({
          lat: point.lat,
          lng: point.lng,
          weight: 1,
        })),
      ),
    [countryPoints],
  )

  const arcsData = useMemo(() => {
    const topByGdp = [...countryPoints]
      .filter((point) => point.gdp != null)
      .sort((a, b) => b.gdp - a.gdp)
      .slice(0, 12)

    if (topByGdp.length < 4) return []

    return topByGdp.map((start, index) => {
      const end = topByGdp[(index + 3) % topByGdp.length]
      const flow = Math.min(start.population, end.population)

      return {
        startLat: start.lat,
        startLng: start.lng,
        endLat: end.lat,
        endLng: end.lng,
        from: start.name,
        to: end.name,
        flow,
      }
    })
  }, [countryPoints])

  const countryDetails = selectedCountry
    ? countryDataByIso[getIso3(selectedCountry)] ?? null
    : null

  const minGdp = gdpExtent[0] ?? 0
  const maxGdp = gdpExtent[1] ?? 1
  const gdpRange = maxGdp - minGdp || 1
  const selectedIso = selectedCountry ? getIso3(selectedCountry) : null

  function getCountryColor(feature) {
    const iso3 = getIso3(feature)
    const country = iso3 ? countryDataByIso[iso3] : null
    const isSelected = selectedIso && iso3 && selectedIso === iso3
    if (isSelected) return '#ffb703'
    if (!country || country.gdp == null) return 'rgba(90, 110, 140, 0.45)'

    const ratio = Math.min(1, Math.max(0, (country.gdp - minGdp) / gdpRange))
    const red = Math.round(40 + ratio * 160)
    const green = Math.round(90 + ratio * 70)
    const blue = Math.round(200 - ratio * 120)

    return `rgba(${red}, ${green}, ${blue}, 0.82)`
  }

  return (
    <main className="layout">
      <header className="topbar">
        <div>
          <h1>GeoScope</h1>
          <p>Globo com PIB, população, heatmap 3D e linhas animadas de fluxo.</p>
        </div>
        <span className="badge">Fonte: World Bank ({DATA_YEAR})</span>
      </header>

      <section className="content">
        <div className="globe-wrap">
          {isLoading && <div className="status-card">Carregando dados globais...</div>}
          {error && <div className="status-card error">{error}</div>}

          <Globe
            ref={globeRef}
            backgroundColor="#05070f"
            globeImageUrl="https://unpkg.com/three-globe/example/img/earth-night.jpg"
            bumpImageUrl="https://unpkg.com/three-globe/example/img/earth-topology.png"
            polygonsData={countries}
            polygonAltitude={(feature) =>
              selectedIso && selectedIso === getIso3(feature) ? 0.05 : 0.01
            }
            polygonCapColor={getCountryColor}
            polygonSideColor={() => 'rgba(25, 34, 48, 0.9)'}
            polygonStrokeColor={() => 'rgba(195, 220, 255, 0.28)'}
            polygonLabel={(feature) => {
              const country = countryDataByIso[getIso3(feature)]
              if (!country) return `<b>${feature?.properties?.name ?? 'País'}</b>`
              return `<b>${country.name}</b><br/>PIB: ${formatCurrency(country.gdp)}<br/>População: ${formatCompactNumber(country.population)}`
            }}
            onPolygonClick={(feature) => setSelectedCountry(feature)}
            hexBinPointsData={heatmapPoints}
            hexBinPointLat="lat"
            hexBinPointLng="lng"
            hexBinPointWeight="weight"
            hexBinResolution={3}
            hexMargin={0.25}
            hexAltitude={(hex) => Math.min(0.65, (hex.sumWeight ?? 0) * 0.015)}
            hexTopColor={(hex) =>
              `rgba(255, 115, 86, ${Math.min(0.95, 0.18 + (hex.sumWeight ?? 0) * 0.022)})`
            }
            hexSideColor={() => 'rgba(255, 90, 60, 0.2)'}
            hexTopCurvatureResolution={2}
            arcsData={arcsData}
            arcLabel={(arc) =>
              `${arc.from} ➜ ${arc.to}<br/>Fluxo estimado: ${formatCompactNumber(arc.flow)}`
            }
            arcStartLat="startLat"
            arcStartLng="startLng"
            arcEndLat="endLat"
            arcEndLng="endLng"
            arcColor={() => ['#74c0fc', '#f06595']}
            arcDashLength={0.42}
            arcDashGap={1}
            arcDashAnimateTime={1700}
            arcStroke={0.9}
          />
        </div>

        <aside className="panel">
          <h2>Detalhes</h2>
          {!countryDetails && <p>Clique em um país para ver os dados.</p>}

          {countryDetails && (
            <div className="card">
              <h3>{countryDetails.name}</h3>
              <dl>
                <div>
                  <dt>PIB</dt>
                  <dd>{formatCurrency(countryDetails.gdp)}</dd>
                </div>
                <div>
                  <dt>População</dt>
                  <dd>{formatCompactNumber(countryDetails.population)}</dd>
                </div>
                <div>
                  <dt>Código</dt>
                  <dd>{countryDetails.iso3}</dd>
                </div>
                <div>
                  <dt>Centroide</dt>
                  <dd>
                    {countryDetails.lat.toFixed(2)}°, {countryDetails.lng.toFixed(2)}°
                  </dd>
                </div>
              </dl>
            </div>
          )}

          <div className="legend">
            <h3>Legenda</h3>
            <ul>
              <li>
                <span className="legend-dot country"></span>Cor dos países: gradiente por PIB
              </li>
              <li>
                <span className="legend-dot heat"></span>Heatmap 3D: concentração populacional
              </li>
              <li>
                <span className="legend-dot arc"></span>Arcos animados: fluxos estimados
              </li>
            </ul>
          </div>
        </aside>
      </section>

      <footer className="footer">
        <p>
          Dica: arraste para orbitar, use scroll para zoom e clique em países para abrir dados.
        </p>
      </footer>
    </main>
  )
}

export default App
