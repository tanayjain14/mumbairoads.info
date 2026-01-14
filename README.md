# Mumbai Roads Monitor

A Next.js dashboard application for monitoring Mumbai's road infrastructure, tracking potholes, contractor accountability, and public spending.

## Features

- 🗺️ **Interactive Map**: Mapbox-powered map showing Mumbai roads with real-time pothole density visualization
- 📊 **Statistics Dashboard**: Track total roads, active potholes, spending, and contractor metrics
- 🏗️ **Contractor Accountability**: View contractor ratings, assigned roads, and repair history
- 💰 **Spending Transparency**: Track repair costs and total spending per road
- 🎨 **Dark Theme**: Modern "situation room" aesthetic with custom color scheme

## Tech Stack

- **Next.js 14** (App Router)
- **TypeScript**
- **Tailwind CSS** (custom dark theme)
- **Mapbox GL JS** (mapping)
- **Zustand** (state management - available)
- **Vercel Postgres** (database - available)

## Getting Started

### Prerequisites

- Node.js 18+ 
- npm or yarn
- Mapbox account and access token

### Installation

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```

3. Create `.env.local` file:
   ```env
   NEXT_PUBLIC_MAPBOX_TOKEN=your_mapbox_token_here
   ```

4. Run the development server:
   ```bash
   npm run dev
   ```

5. Open [http://localhost:3000](http://localhost:3000) in your browser

## Project Structure

```
src/
├── app/
│   ├── layout.tsx      # Root layout
│   ├── page.tsx         # Main dashboard page
│   └── globals.css      # Global styles and theme
├── components/
│   ├── Map/
│   │   └── MumbaiMap.tsx    # Mapbox map component
│   ├── RoadDetailPanel.tsx  # Road details side panel
│   └── StatsBar.tsx         # Statistics bar
```

## Current Status

- ✅ Map visualization with color-coded roads
- ✅ Road detail panel with mock data
- ✅ Statistics dashboard
- ✅ Dark theme implementation
- ⏳ API integration (pending)
- ⏳ Database integration (pending)
- ⏳ Real-time updates (pending)

## Development Notes

### Recent Fixes
- Fixed infinite re-render issue in `MumbaiMap.tsx` by properly managing useEffect dependencies
- Memoized callbacks to prevent unnecessary re-renders

### Map Configuration
- Center: Mumbai (72.8777, 19.076)
- Default zoom: 11
- Style: Mapbox Dark v11

### Color Coding
- **Green** (0-5 potholes): Low density
- **Yellow** (6-15 potholes): Medium density
- **Orange** (16-30 potholes): High density
- **Red** (30+ potholes): Critical density

## Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm start` - Start production server
- `npm run lint` - Run ESLint

## License

Private project
