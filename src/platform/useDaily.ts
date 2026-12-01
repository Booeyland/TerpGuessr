import { useEffect, useState } from "react";
import { countdown, easternDay } from "../logic";
import { ARCADE_EVENT, loadDailyStore } from "./daily";
export function useDaily() {
  const [store, setStore] = useState(loadDailyStore);
  const [clock, setClock] = useState(() => ({
    day: easternDay(),
    reset: countdown(),
  }));
  useEffect(() => {
    const update = () => setStore(loadDailyStore());
    const timer = setInterval(
      () => setClock({ day: easternDay(), reset: countdown() }),
      1000,
    );
    window.addEventListener(ARCADE_EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      clearInterval(timer);
      window.removeEventListener(ARCADE_EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, []);
  return { store, ...clock };
}
