import { createContext, useContext, useState, useEffect, useCallback } from "react";
import Taro from "@tarojs/taro";

const STORAGE_KEY = "settings_dark_mode";

const ThemeContext = createContext({
  darkMode: false,
  toggleDarkMode: () => {},
});

function getStoredDarkMode() {
  try {
    const val = Taro.getStorageSync(STORAGE_KEY);
    return !!val;
  } catch {
    return false;
  }
}

export function ThemeProvider({ children }) {
  const [darkMode, setDarkMode] = useState(getStoredDarkMode);

  const toggleDarkMode = useCallback((value) => {
    try {
      setDarkMode(value);
      Taro.setStorageSync(STORAGE_KEY, value);
      Taro.setNavigationBarColor({
        frontColor: value ? "#ffffff" : "#000000",
        backgroundColor: value ? "#1a1d2e" : "#ffffff",
      });
      Taro.setBackgroundColor({
        backgroundColor: value ? "#1a1d2e" : "#ffffff",
      });
    } catch (e) {
      console.error("[ThemeProvider] toggleDarkMode error:", e);
    }
  }, []);

  useEffect(() => {
    if (darkMode) {
      toggleDarkMode(true);
    }
  }, []);

  return (
    <ThemeContext.Provider value={{ darkMode, toggleDarkMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function isForceUpdate() {
  try {
    return !!Taro.getStorageSync("settings_force_update");
  } catch {
    return false;
  }
}
