import { createApp } from "vue";
import { createPinia } from "pinia";
import "./assets/css/styles.css";
import App from "./App.vue";
import { useAuthStore } from "./stores/auth";
import router from "./router";
import PrimeVue from "primevue/config";
import ToastService from "primevue/toastservice";
import ConfirmationService from "primevue/confirmationservice";
import AppPreset from "./presets";
import Tooltip from "primevue/tooltip";

const app = createApp(App);
const pinia = createPinia();

app.use(pinia);
app.use(ToastService);
app.use(ConfirmationService);
app.use(PrimeVue, {
  theme: {
    preset: AppPreset,
    // The pages only have light colors, so the components must not follow the system.
    options: { darkModeSelector: "none" },
  },
});
app.directive("tooltip", Tooltip);
// Restore the session from stored tokens. Route guards wait for this.
void useAuthStore().init();
app.use(router);
app.mount("#app");
