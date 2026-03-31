/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        primary: {
          500: "#38bdf8",
          600: "#0ea5e9"
        }
      },
      boxShadow: {
        glass: "0 18px 45px rgba(15,23,42,0.85)"
      },
      backdropBlur: {
        glass: "18px"
      }
    }
  },
  plugins: []
};
