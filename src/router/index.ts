import {
  createRouter,
  createWebHistory,
  type RouteLocationNormalized,
  type RouteRecordRaw,
} from "vue-router";
import { useAuthStore } from "@/stores/auth";
import { useProfileStore } from "@/stores/profile";

/** Names the page that opened a missing page from the server. */
const RELOADED_BY = "reloaded_by";
const thisPage = String(performance.timeOrigin);
/** The navigation that is running, and the last one handed to the server. */
let current: RouteLocationNormalized | undefined;
let handedOver: RouteLocationNormalized | undefined;

/**
 * A deploy removes the files of the previous version, so a tab that is still
 * open cannot load the pages it has not shown yet. Open such a page from the
 * server instead, which brings the new version. When it is missing there too,
 * the error is passed on, so this never repeats by itself.
 */
const page =
  <T>(load: () => Promise<T>) =>
  (): Promise<T> =>
    load().catch((error: unknown) => {
      const reloadedBy = sessionStorage.getItem(RELOADED_BY);
      if (reloadedBy && reloadedBy !== thisPage) throw error;

      // The layout and the view of one page are often missing together.
      if (current && current !== handedOver) {
        handedOver = current;
        sessionStorage.setItem(RELOADED_BY, thisPage);

        const { pathname, search, hash } = window.location;
        if (pathname + search + hash === current.fullPath) {
          window.location.reload();
        } else {
          window.location.assign(current.fullPath);
        }
      }

      // Wait for the browser to leave, so no error shows up in between.
      return new Promise<never>(() => {});
    });

const routes: Readonly<RouteRecordRaw[]> = [
  {
    path: "/",
    name: "mainLayout",
    component: page(() => import("@/layouts/MainLayout.vue")),
    children: [
      {
        path: "",
        name: "homeView",
        component: page(() => import("@/views/HomeView.vue")),
      },
    ],
  },
  {
    path: "/auth",
    name: "authLayout",
    redirect: { name: "loginView" },
    component: page(() => import("@/layouts/AuthLayout.vue")),
    children: [
      {
        path: "callback",
        name: "authCallbackView",
        component: page(() => import("@/views/auth/AuthCallbackView.vue")),
      },
      {
        path: "login",
        name: "loginView",
        meta: { guestOnly: true },
        component: page(() => import("@/views/auth/LoginView.vue")),
      },
      {
        path: "register",
        name: "registerView",
        meta: { guestOnly: true },
        component: page(() => import("@/views/auth/RegisterView.vue")),
      },
    ],
  },
  {
    path: "/app",
    name: "appLayout",
    redirect: { name: "chatsView" },
    meta: { requiresAuth: true },
    component: page(() => import("@/layouts/AppLayout.vue")),
    children: [
      {
        path: "chats",
        name: "chatsView",
        component: page(() => import("@/views/app/ChatsView.vue")),
      },
      {
        path: "people/:id",
        name: "personView",
        props: true,
        component: page(() => import("@/views/app/PersonView.vue")),
      },
      {
        path: "blocked",
        name: "blockedView",
        component: page(() => import("@/views/app/BlockedView.vue")),
      },
      {
        path: "reports",
        name: "reportsView",
        meta: { staffOnly: true },
        component: page(() => import("@/views/app/ReportsView.vue")),
      },
      {
        path: "reports/:type(user|group)/:id",
        name: "reportCaseView",
        meta: { staffOnly: true },
        props: true,
        component: page(() => import("@/views/app/ReportCaseView.vue")),
      },
    ],
  },
  {
    path: "/:missing(.*)*",
    name: "notFoundView",
    component: page(() => import("@/views/NotFoundView.vue")),
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

router.beforeEach((to) => {
  current = to;
});

router.afterEach((_to, _from, failure) => {
  if (!failure) sessionStorage.removeItem(RELOADED_BY);
});

/** Only decides what is shown. The server refuses everyone else by itself. */
const isStaff = async (): Promise<boolean> => {
  const own = useProfileStore();
  try {
    if (!own.profile) await own.load();
  } catch (error) {
    console.error(error);
  }
  return own.isStaff;
};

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
  if (to.meta.staffOnly && !(await isStaff())) {
    return { name: "chatsView", replace: true };
  }
});

export default router;
