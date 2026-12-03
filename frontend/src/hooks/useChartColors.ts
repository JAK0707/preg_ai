import { useTheme } from '@/context/ThemeContext'

// Recharts props (stroke, fill, contentStyle) need literal color values —
// they can't consume CSS custom properties the way Tailwind classes can.
// This hook mirrors the two theme palettes defined in index.css so charts
// stay legible (and on-brand, navy/teal per the pitch-deck palette) in
// both modes.
export function useChartColors() {
  const { theme } = useTheme()
  const dark = theme === 'dark'

  return {
    grid: dark ? '#1E343E' : '#DDE2EA',
    axisLine: dark ? '#1E343E' : '#DDE2EA',
    tick: dark ? '#9BAAB6' : '#5B6472',
    tooltipBg: dark ? '#12282F' : '#FFFFFF',
    tooltipBorder: dark ? '#1E343E' : '#DDE2EA',
    tooltipLabel: dark ? '#9BAAB6' : '#5B6472',
    brand: dark ? '#22E1F0' : '#1E3A5F',
    secondary: dark ? '#34D399' : '#0D9488',
    mutedLine: dark ? '#647582' : '#8B93A1',
    purple: dark ? '#A78BFA' : '#7C3AED',
    gold: dark ? '#FBBF24' : '#B48321',
    good: dark ? '#34D399' : '#059669',
    warn: dark ? '#FBBF24' : '#D97706',
    bad: dark ? '#F87171' : '#DC2626',
    barInactive: dark ? '#1E343E' : '#DDE2EA',
  }
}
