export const THEME_KEY = "tema";

/** Va en la cabecera y corre antes de pintar: sin esto, el modo oscuro parpadearía en blanco al cargar. */
export const THEME_SCRIPT = `try{if(localStorage.getItem("${THEME_KEY}")==="dark")document.documentElement.dataset.theme="dark"}catch{}`;
