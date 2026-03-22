[Leia em Portugues](README-pt-br.md)

# GeoScope — Interactive 3D Map (Three.js + React)

Application featuring an interactive 3D globe for global data visualization with:

- Click on a country to view details (GDP and population)
- 3D heatmap over the globe (approximate population density)
- Animated flow lines/arcs between countries
- Public data via World Bank API

## Stack

- React + Vite
- Three.js via `react-globe.gl`
- D3 (`d3-array`, `d3-geo`) for geographic data processing

## How to run
```bash
npm install
npm run dev
```

Production build:
```bash
npm run build
```

## Data sources

- Global borders (GeoJSON): public dataset hosted on GitHub
- World Bank indicators:
  - GDP (`NY.GDP.MKTP.CD`)
  - Population (`SP.POP.TOTL`)

## Notes

- The app requires internet access to fetch data.
- Countries with insufficient data are displayed with a neutral style.