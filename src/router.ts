import { createRouter, createWebHistory } from "vue-router";
import DashboardView from "./views/DashboardView.vue";

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/", name: "dashboard", component: DashboardView },
    {
      path: "/ask",
      name: "ask",
      component: () => import("./views/AskView.vue"),
    },
    { path: "/:pathMatch(.*)*", redirect: "/" },
  ],
  scrollBehavior: () => ({ top: 0 }),
});

router.afterEach((to) => {
  document.title =
    to.name === "ask"
      ? "Ask the data | Student Performance"
      : "Student Performance Dashboard";
});
