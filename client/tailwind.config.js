/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,jsx}',
    './components/**/*.{js,jsx}',
    './lib/**/*.{js,jsx}',
  ],
  theme: {
    extend: {
      colors: {
        wiz: {
          bg: '#060A13', surface: '#0C1220', card: '#111827', elevated: '#172033',
          border: '#1E293B', 'border-light': '#2D3B54',
          accent: '#818CF8', 'accent-deep': '#6366F1', 'accent-light': '#C7D2FE', 'accent-glow': 'rgba(129,140,248,0.12)',
          emerald: '#34D399', 'emerald-deep': '#10B981',
          amber: '#FBBF24', 'amber-deep': '#F59E0B',
          rose: '#FB7185', 'rose-deep': '#F43F5E',
          sky: '#38BDF8', 'sky-deep': '#0EA5E9',
          violet: '#A78BFA',
          text: '#F1F5F9', 'text-secondary': '#CBD5E1', muted: '#94A3B8', dim: '#64748B', faint: '#334155',
        },
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'system-ui', 'sans-serif'],
        body: ['"DM Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'mesh-1': 'radial-gradient(at 20% 20%, rgba(129,140,248,0.08) 0, transparent 60%), radial-gradient(at 80% 80%, rgba(52,211,153,0.06) 0, transparent 60%)',
      },
      animation: {
        'float': 'float 6s ease-in-out infinite',
        'float-slow': 'float 8s ease-in-out infinite',
        'pulse-soft': 'pulseSoft 3s ease-in-out infinite',
        'slide-up': 'slideUp 0.6s cubic-bezier(0.16,1,0.3,1)',
        'slide-down': 'slideDown 0.4s cubic-bezier(0.16,1,0.3,1)',
        'fade-in': 'fadeIn 0.5s ease-out',
        'bounce-in': 'bounceIn 0.6s cubic-bezier(0.34,1.56,0.64,1)',
        'wiggle': 'wiggle 0.6s ease-in-out',
        'typing': 'typing 1.5s steps(20) forwards, blink 0.7s step-end infinite alternate',
      },
      keyframes: {
        float: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-12px)' } },
        pulseSoft: { '0%,100%': { opacity: '1' }, '50%': { opacity: '0.7' } },
        slideUp: { '0%': { opacity: '0', transform: 'translateY(24px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
        slideDown: { '0%': { opacity: '0', transform: 'translateY(-16px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
        fadeIn: { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        bounceIn: { '0%': { opacity: '0', transform: 'scale(0.8)' }, '100%': { opacity: '1', transform: 'scale(1)' } },
        wiggle: { '0%,100%': { transform: 'rotate(0deg)' }, '25%': { transform: 'rotate(-5deg)' }, '75%': { transform: 'rotate(5deg)' } },
        typing: { '0%': { width: '0' }, '100%': { width: '100%' } },
        blink: { '50%': { borderColor: 'transparent' } },
      },
    },
  },
  plugins: [],
};
