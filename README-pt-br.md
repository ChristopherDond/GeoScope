[Read in English](README.md)

# GeoScope — Mapa 3D Interativo (Three.js + React)

Aplicação com globo 3D interativo para visualização de dados globais com:

- Clique em país para ver detalhes (PIB e população)
- Heatmap 3D sobre o globo (densidade populacional aproximada)
- Linhas/arcos animados de fluxo entre países
- Dados públicos via API do World Bank

## Stack

- React + Vite
- Three.js via `react-globe.gl`
- D3 (`d3-array`, `d3-geo`) para processamento de dados geográficos

## Como rodar

```bash
npm install
npm run dev
```

Build de produção:

```bash
npm run build
```

## Fontes de dados

- Fronteiras globais (GeoJSON): dataset público hospedado no GitHub
- Indicadores World Bank:
  - PIB (`NY.GDP.MKTP.CD`)
  - População (`SP.POP.TOTL`)

## Observações

- O app depende de acesso à internet para buscar os dados.
- Países sem dados suficientes aparecem com estilo neutro.
