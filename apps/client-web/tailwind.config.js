/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['IBM Plex Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        clinical: {
          50: '#EFF8FF',
          100: '#D1E9FF',
          500: '#1570EF',
          600: '#175CD3',
          700: '#194185',
          canvas: '#F9FAFB',
          surface: '#FFFFFF',
          sidebar: '#FCFCFD',
          border: '#EAECF0',
          borderStrong: '#D0D5DD',
          primary: '#1570EF',
          primaryHover: '#2E90FA',
          primaryPressed: '#175CD3',
          primarySoft: '#EFF8FF',
          primaryRing: '#D1E9FF',
          ink: '#101828',
          inkStrong: '#1D2939',
          inkLabel: '#344054',
          inkBody: '#475467',
          inkMuted: '#667085',
          inkSubtle: '#98A2B3',
          success: '#027A48',
          warning: '#B54708',
          error: '#B42318',
        },
        aisGreen: '#12B76A',
        aisYellow: '#F79009',
        aisRed: '#F04438',
      },
    },
  },
  plugins: [],
}
