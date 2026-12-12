/**
 * Dashboards — server-only public API.
 * Other modules and app/ pages import dashboard only through index.ts / server.ts / actions.ts / ui.ts.
 */
import "server-only";

export { getDashboardAttention, type DashboardAttention } from "./attention.service";
