import {
  createRouter,
  createWebHistory,
  type RouteRecordRaw,
} from "vue-router";
import { useAuthStore } from "@/stores/auth";

const routes: Readonly<RouteRecordRaw[]> = [
  {
    path: "/",
    name: "mainLayout",
    component: () => import("@/layouts/MainLayout.vue"),
    children: [
      {
        path: "",
        name: "homeView",
        component: () => import("@/views/HomeView.vue"),
      },
    ],
  },
  {
    path: "/auth",
    name: "authLayout",
    component: () => import("@/layouts/AuthLayout.vue"),
    children: [
      {
        path: "callback",
        name: "authCallbackView",
        component: () => import("@/views/auth/AuthCallbackView.vue"),
      },
      {
        path: "login",
        name: "loginView",
        meta: { guestOnly: true },
        component: () => import("@/views/auth/LoginView.vue"),
      },
      {
        path: "register",
        name: "registerView",
        meta: { guestOnly: true },
        component: () => import("@/views/auth/RegisterView.vue"),
      },
    ],
  },
  {
    path: "/app",
    name: "appLayout",
    meta: { requiresAuth: true },
    component: () => import("@/layouts/AppLayout.vue"),
    children: [
      {
        path: "chats",
        name: "chatsView",
        component: () => import("@/views/app/ChatsView.vue"),
      },
    ],
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

// The landing page and /auth/callback have no meta, so they never wait for the
// session and never redirect. The callback has to stay to show OAuth errors.
router.beforeEach(async (to) => {
  if (!to.meta.requiresAuth && !to.meta.guestOnly) return;

  const auth = useAuthStore();
  await auth.init();

  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { name: "loginView", replace: true };
  }
  if (to.meta.guestOnly && auth.isAuthenticated) {
    return { name: "chatsView", replace: true };
  }
});

export default router;
