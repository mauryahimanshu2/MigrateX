import { createTheme } from "@mui/material/styles";

const muiTheme = createTheme({
  palette: {
    mode: "light",
    primary: {
      main: "#ea580c",
      light: "#f59e0b",
      dark: "#c2410c",
    },
    secondary: {
      main: "#d97706",
      light: "#fbbf24",
      dark: "#b45309",
    },
    background: {
      default: "#fffbf5",
      paper: "#fffdf9",
    },
    text: {
      primary: "#111827",
      secondary: "#4b5563",
    },
    divider: "#f0e4d4",
  },
  typography: {
    fontFamily: '"Josefin Sans", system-ui, -apple-system, sans-serif',
    h1: { fontFamily: '"Josefin Sans", sans-serif', fontWeight: 700 },
    h2: { fontFamily: '"Josefin Sans", sans-serif', fontWeight: 700 },
    h3: { fontFamily: '"Josefin Sans", sans-serif', fontWeight: 700 },
    button: {
      fontFamily: '"Josefin Sans", sans-serif',
      textTransform: "none",
      fontWeight: 600,
    },
  },
  shape: {
    borderRadius: 12,
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: "12px",
          paddingInline: 20,
          paddingBlock: 10,
          boxShadow: "none",
          "&:hover": {
            boxShadow: "none",
          },
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          fontFamily: '"Josefin Sans", sans-serif',
          backgroundColor: "#fffaf2",
          borderRadius: "12px",
          fontSize: "0.95rem",
          "& fieldset": {
            borderColor: "#e9d8c3",
            transition: "border-color 0.2s ease",
          },
          "&:hover fieldset": {
            borderColor: "#f59e0b",
          },
          "&.Mui-focused": {
            backgroundColor: "#ffffff",
            boxShadow: "0 0 0 3px rgba(245, 158, 11, 0.18)",
          },
          "&.Mui-focused fieldset": {
            borderColor: "#ea580c",
            borderWidth: "1.5px",
          },
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: "22px",
        },
      },
    },
  },
});

export default muiTheme;
