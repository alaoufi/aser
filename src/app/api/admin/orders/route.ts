import { api, json, jsonBody } from "@/server/http";
import { requireUser } from "@/server/auth";
import { adminOrders, deleteTrialOrder } from "@/server/admin";
export const GET = api(async (request) =>
  json({
    orders: await adminOrders(await requireUser(request)),
  }),
);
/** حذف طلب تجريبي لمراجعة المتجر (المدير العام فقط). */
export const DELETE = api(
  async (request) =>
    json(
      await deleteTrialOrder(
        await requireUser(request),
        await jsonBody(request),
      ),
    ),
  true,
);
