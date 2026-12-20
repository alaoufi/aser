"use client";
import { askConfirm } from "@/components/public/confirm-host";
import { SITE_URL } from "@/lib/seo";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { City } from "@/lib/types";
import { LocationFields } from "@/components/public/location-fields";
import { LocationLink } from "./location-share";
import { OrderChatButton } from "./chat";
import { DirectoryButton } from "./directory";
import { collectIssues, FormIssues, type FormIssue } from "./form-issues";
import { Stars } from "@/components/public/stars";
import { NATIONALITIES } from "@/lib/nationalities";
import { T, useTx } from "@/components/site-texts";
import type { SiteTextKey } from "@/lib/site-texts";
import {
  AccountShell,
  Guard,
  LoginForm,
  Message,
  api,
  isFamilyAccount,
  s,
  useSession,
} from "./shared";

type Courier = {
  id: string;
  name: string;
  cityId: string;
  regionId: string;
  carType: string;
  nationality: string | null;
  documentId: string | null;
  nationalId: string;
  showPhone: boolean;
  showWhatsapp: boolean;
  status: "pending" | "approved" | "rejected" | "suspended";
  reviewReason: string | null;
  active: boolean;
  cityPrice: number | null;
  centers: { nodeId: string; price: number | null }[];
  /** المندوب الخاص: اسم الأسرة التي سجّلته؛ null للمندوب العام. */
  familyName: string | null;
};
type CenterOption = { cityId: string; id: string; name: string };
const toPrice = (v: FormDataEntryValue | null) => {
  const t = String(v ?? "")
    .trim()
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  return t === "" ? null : Number(t);
};
const statusText: Record<Courier["status"], [SiteTextKey, SiteTextKey]> = {
  pending: [
    "x.courier.panel.status.pending",
    "x.courier.panel.status.pendingHint",
  ],
  approved: [
    "x.courier.panel.status.approved",
    "x.courier.panel.status.approvedHint",
  ],
  rejected: [
    "x.courier.panel.status.rejected",
    "x.courier.panel.status.rejectedHint",
  ],
  suspended: [
    "x.courier.panel.status.suspended",
    "x.courier.panel.status.suspendedHint",
  ],
};

/** شارة المندوب الخاص بأسرة. */
export function PrivateCourierBadge({ family }: { family: string }) {
  const { tx } = useTx();
  return (
    <span className={s.privateCourier}>
      {tx("courier.privateBadge", { family })}
    </span>
  );
}

/** لوحة المندوب: تسجيله وبياناته (الاسم الحقيقي، الهوية رقمًا وصورة، نوع السيارة، مدينة العمل). */
export function CourierPanel() {
  const { tx, txb } = useTx();
  const session = useSession();
  const [courier, setCourier] = useState<Courier | null>(null);
  const [cities, setCities] = useState<City[]>([]);
  const [centers, setCenters] = useState<CenterOption[]>([]);
  const [city, setCity] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [issues, setIssues] = useState<FormIssue[]>([]);
  const uploaded = useRef<{ file: File; id: string } | null>(null);
  async function load() {
    const d = await api<{
      courier: Courier | null;
      cities: City[];
      centers: CenterOption[];
    }>("/api/courier/profile");
    setCourier(d.courier);
    setCities(d.cities);
    setCenters(d.centers ?? []);
    setCity(d.courier?.cityId ?? "");
  }
  useEffect(() => {
    if (!session.user) return;
    load()
      .catch((e) => setError(e.message))
      .finally(() => setLoaded(true));
  }, [session.user?.id]);
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSuccess("");
    // النواقص كلها في رسالة واحدة واضحة قبل الإرسال.
    const found = collectIssues(e.currentTarget);
    setIssues(found);
    if (found.length) return;
    const f = new FormData(e.currentTarget);
    setBusy(true);
    try {
      let documentId = courier?.documentId ?? "";
      const file = f.get("idImage");
      if (file instanceof File && file.size) {
        if (
          file.size > 10 * 1024 * 1024 ||
          !["image/jpeg", "image/png", "application/pdf"].includes(file.type)
        )
          throw Error(txb("x.courier.panel.err.idImageType"));
        if (uploaded.current?.file === file) documentId = uploaded.current.id;
        else {
          const form = new FormData();
          form.set("file", file);
          form.set("type", "national_id");
          const d = await api<{ id: string }>("/api/documents", {
            method: "POST",
            saved: false,
            body: form,
          });
          documentId = d.id;
          uploaded.current = { file, id: d.id };
        }
      }
      if (!documentId) throw Error(txb("x.courier.panel.err.idImageMissing"));
      const r = await api<{ status: Courier["status"] }>(
        "/api/courier/profile",
        {
          method: "POST",
          saved: "toast.courierProfile",
          body: JSON.stringify({
            name: f.get("name"),
            nationalId: f.get("nationalId"),
            documentId,
            carType: f.get("carType"),
            nationality: f.get("nationality"),
            cityId: f.get("cityId"),
            showPhone: f.has("showPhone"),
            showWhatsapp: f.has("showWhatsapp"),
            cityPrice: toPrice(f.get("cityPrice")),
            centers: cityCenters
              .filter((c) => f.has("center:" + c.id))
              .map((c) => ({
                nodeId: c.id,
                price: toPrice(f.get("centerPrice:" + c.id)),
              })),
          }),
        },
      );
      await load();
      setSuccess(
        r.status === "approved"
          ? txb("x.courier.panel.saved")
          : txb("x.courier.panel.savedPending"),
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const cityCenters = centers.filter((c) => c.cityId === city);
  const savedCenter = (id: string) =>
    courier?.centers?.find((c) => c.nodeId === id);
  async function toggleActive() {
    if (!courier) return;
    setError("");
    try {
      const r = await api<{ active: boolean }>("/api/courier/active", {
        method: "PUT",
        saved: "toast.courierActive",
        body: JSON.stringify({ active: !courier.active }),
      });
      setCourier({ ...courier, active: r.active });
    } catch (err) {
      setError((err as Error).message);
    }
  }
  if (session.ready && !session.user)
    return (
      <AccountShell>
        <h1>
          <T k="x.courier.panel.registerTitle" />
        </h1>
        <p className={s.muted}>
          <T k="x.courier.panel.registerIntro" />
        </p>
        <LoginForm register onVerified={() => window.location.reload()} />
      </AccountShell>
    );
  return (
    <AccountShell>
      <h1>
        <T k="x.courier.panel.title" />
      </h1>
      <Guard {...session} />
      {courier && (
        <section
          className={`${s.card} ${s.familyStatus}`}
          aria-label={txb("x.courier.panel.statusRegion")}
        >
          {courier.familyName && (
            <PrivateCourierBadge family={courier.familyName} />
          )}
          <p className={s.familyStatusHead}>
            {txb("x.courier.panel.statusLabel")}{" "}
            <strong>{txb(statusText[courier.status][0])}</strong>
          </p>
          <p>
            {courier.familyName
              ? courier.status === "approved"
                ? tx("x.courier.panel.privateApproved", {
                    family: courier.familyName,
                  })
                : tx("x.courier.panel.privateStopped", {
                    family: courier.familyName,
                  })
              : tx(statusText[courier.status][1])}
          </p>
          {courier.reviewReason && (
            <p className={s.familyStatusReason}>
              {txb("x.courier.panel.adminNote", { note: courier.reviewReason })}
            </p>
          )}
          <p>
            {txb("x.courier.panel.nowLabel")}{" "}
            <strong>
              {courier.active
                ? courier.familyName
                  ? txb("x.courier.panel.activePrivate")
                  : txb("x.courier.panel.active")
                : courier.familyName
                  ? txb("x.courier.panel.inactivePrivate")
                  : txb("x.courier.panel.inactive")}
            </strong>
          </p>
          <div className={s.actions}>
            <button
              type="button"
              className={courier.active ? s.buttonSecondary : s.button}
              onClick={toggleActive}
              aria-pressed={courier.active}
            >
              {courier.active
                ? txb("x.courier.panel.goInactive")
                : txb("x.courier.panel.goActive")}
            </button>
            <Link href="/messages">{txb("x.courier.panel.chatsLink")}</Link>
          </div>
        </section>
      )}
      {courier?.status === "approved" && <CourierDeliveries />}
      <Message error={error} success={success} />
      {session.user && loaded && !courier?.familyName && (
        <form
          className={`${s.form} ${s.card}`}
          onSubmit={save}
          noValidate
          onChange={(e) => {
            const t = e.target as unknown as HTMLSelectElement;
            if (t.name === "cityId") setCity(t.value);
          }}
        >
          <h2>
            <T k="x.courier.form.title" />
          </h2>
          <p className={s.muted}>
            <T k="x.courier.form.intro" />
          </p>
          <div className={s.grid}>
            <label className={s.field}>
              {txb("x.courier.form.realName")}
              <input
                name="name"
                required
                minLength={2}
                maxLength={120}
                defaultValue={courier?.name ?? session.user.name}
              />
            </label>
            <label className={s.field}>
              {txb("x.courier.form.phone")}
              <input value={session.user.phone} dir="ltr" readOnly />
            </label>
            <label className={s.field}>
              {txb("x.courier.form.nationalId")}
              <input
                name="nationalId"
                inputMode="numeric"
                dir="ltr"
                required
                pattern="[0-9٠-٩۰-۹]{10}"
                maxLength={10}
                defaultValue={courier?.nationalId ?? ""}
                autoComplete="off"
              />
            </label>
            <NationalityField defaultValue={courier?.nationality ?? ""} />
            <label className={s.field}>
              {txb("x.courier.form.carType")}
              <input
                name="carType"
                required
                minLength={2}
                maxLength={80}
                placeholder={txb("x.courier.form.carTypeHint")}
                defaultValue={courier?.carType ?? ""}
              />
            </label>
          </div>
          <label className={s.field}>
            {txb("x.courier.form.idImage")}
            <input
              name="idImage"
              type="file"
              accept=".jpg,.jpeg,.png,.pdf"
              required={!courier?.documentId}
            />
            <small>
              {courier?.documentId
                ? tx("x.courier.form.idImageSaved")
                : tx("x.courier.form.idImageHint")}
            </small>
          </label>
          {courier?.documentId && (
            <a
              href={`/api/documents/${encodeURIComponent(courier.documentId)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {txb("x.courier.form.viewIdImage")}
            </a>
          )}
          <fieldset>
            <legend>{txb("x.courier.form.workCity")}</legend>
            <div className={s.grid}>
              <LocationFields
                cities={cities}
                defaultCity={courier?.cityId}
                cityName="cityId"
                regionName="regionId"
                required
                className={s.field}
              />
            </div>
          </fieldset>
          <fieldset>
            <legend>{txb("x.courier.form.pricing")}</legend>
            <label className={s.field}>
              {txb("x.courier.form.cityPrice")}
              <input
                name="cityPrice"
                inputMode="decimal"
                dir="ltr"
                pattern="[0-9٠-٩]+(\.[0-9٠-٩]{1,2})?"
                placeholder={txb("x.courier.form.cityPriceHint")}
                defaultValue={courier?.cityPrice ?? ""}
              />
              <small>
                <T k="x.courier.form.cityPriceNote" />
              </small>
            </label>
            {city && cityCenters.length > 0 && (
              <div className={s.courierChoices}>
                <p className={s.muted}>
                  <T k="x.courier.form.centersIntro" />
                </p>
                {cityCenters.map((c) => (
                  <div key={c.id} className={s.grid}>
                    <label>
                      <input
                        type="checkbox"
                        name={"center:" + c.id}
                        defaultChecked={!!savedCenter(c.id)}
                      />{" "}
                      {c.name}
                    </label>
                    <label className={s.field}>
                      {txb("x.courier.form.centerPrice", { name: c.name })}
                      <input
                        name={"centerPrice:" + c.id}
                        inputMode="decimal"
                        dir="ltr"
                        pattern="[0-9٠-٩]+(\.[0-9٠-٩]{1,2})?"
                        placeholder={txb("x.courier.form.centerPriceHint")}
                        defaultValue={savedCenter(c.id)?.price ?? ""}
                      />
                    </label>
                  </div>
                ))}
              </div>
            )}
          </fieldset>
          <fieldset>
            <legend>{txb("x.courier.form.contactLegend")}</legend>
            <div className={s.checks}>
              <label>
                <input
                  type="checkbox"
                  name="showWhatsapp"
                  defaultChecked={courier?.showWhatsapp ?? true}
                />
                {txb("x.courier.whatsapp")}
              </label>
              <label>
                <input
                  type="checkbox"
                  name="showPhone"
                  defaultChecked={courier?.showPhone ?? true}
                />
                {txb("x.courier.call")}
              </label>
            </div>
            <small>
              <T k="x.courier.form.chatAlways" />
            </small>
          </fieldset>
          <FormIssues issues={issues} />
          <button className={s.button} disabled={busy}>
            {busy
              ? txb("x.courier.form.saving")
              : courier
                ? txb("x.courier.form.save")
                : txb("x.courier.form.submit")}
          </button>
        </form>
      )}
    </AccountShell>
  );
}

type Card = {
  id: string;
  userId: string;
  name: string;
  carType: string;
  cityName: string;
  regionName: string;
  phone: string | null;
  whatsapp: string | null;
  cityPrice: number | null;
  centers: { name: string; price: number | null }[];
  ratingAverage?: number | null;
  ratingCount?: number;
  familyName?: string | null;
};
const intl = (phone: string) => phone.replace(/^\+/, "");

type FamilyCourier = {
  id: string;
  userId: string;
  name: string;
  phone: string;
  carType: string;
  vehicle: "car" | "motorcycle" | null;
  status: Courier["status"];
  active: boolean;
  stoppedByAdmin: boolean;
  joined: boolean;
};

/**
 * «مندوبي الخاص»: الأسرة تسجّل مندوبها بالاسم والجوال ونوع السيارة، بتعهّدها بمعرفته
 * ومسؤوليتها عنه، فيُعتمد فورًا ويظهر لها وحدها في إسناد التوصيل.
 */
/** الجنسية: قائمة منسدلة إلزامية (قرار المالك 2026-11-28). */
function NationalityField({ defaultValue = "" }: { defaultValue?: string }) {
  const { tx } = useTx();
  return (
    <label className={s.field}>
      {tx("courier.nationality")}
      <select
        name="nationality"
        required
        defaultValue={defaultValue}
        data-label={tx("courier.nationality")}
        data-reason={tx("courier.nationality.required")}
      >
        <option value="" disabled>
          {tx("courier.nationality.choose")}
        </option>
        {/* القيمة المحفوظة ثابتة، والاسم الظاهر من «نصوص الموقع» (2026-12-18). */}
        {NATIONALITIES.map((n, i) => (
          <option key={n} value={n}>
            {tx(`courier.nationality.option${i + 1}` as SiteTextKey) || n}
          </option>
        ))}
      </select>
    </label>
  );
}

function FamilyCouriers() {
  const { tx } = useTx();
  const [data, setData] = useState<{
    familyName: string;
    pledge: string;
    couriers: FamilyCourier[];
  } | null>(null);
  // ليس أسرة معتمدة بعد: يُشرح السبب بدل إخفاء القسم.
  const [unavailable, setUnavailable] = useState("");
  const [vehicle, setVehicle] = useState<"car" | "motorcycle">("car");
  // التعهد باسم المندوب كما يُكتب (قرار المالك 2026-11-28).
  const [typedName, setTypedName] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [issues, setIssues] = useState<FormIssue[]>([]);
  const [busy, setBusy] = useState(false);
  const load = () =>
    api<{ familyName: string; pledge: string; couriers: FamilyCourier[] }>(
      "/api/producer/couriers",
    )
      .then(setData)
      .catch((e) => setUnavailable((e as Error).message));
  useEffect(() => {
    load();
  }, []);
  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSuccess("");
    const form = e.currentTarget;
    const found = collectIssues(form);
    setIssues(found);
    if (found.length) return;
    const f = new FormData(form);
    setBusy(true);
    try {
      const r = await api<{ status: string }>("/api/producer/couriers", {
        method: "POST",
        saved: "toast.privateCourierAdded",
        body: JSON.stringify({
          name: f.get("name"),
          phone: f.get("phone"),
          nationality: f.get("nationality"),
          vehicle,
          ...(vehicle === "car"
            ? { carModel: f.get("carModel"), carColor: f.get("carColor") }
            : {}),
          pledge: f.has("pledge"),
        }),
      });
      form.reset();
      setVehicle("car");
      setTypedName("");
      await load();
      setSuccess(
        r.status === "approved"
          ? tx("familyCourier.saved")
          : tx("familyCourier.pendingSaved"),
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function stop(k: FamilyCourier) {
    if (!(await askConfirm(tx("familyCourier.stopConfirm", { name: k.name }))))
      return;
    setError("");
    setSuccess("");
    try {
      await api("/api/producer/couriers", {
        method: "PATCH",
        saved: "toast.privateCourierUpdated",
        body: JSON.stringify({ id: k.id }),
      });
      await load();
      setSuccess(tx("familyCourier.stopped"));
    } catch (err) {
      setError((err as Error).message);
    }
  }
  if (unavailable)
    return (
      <section className={s.card} aria-label={tx("familyCourier.title")}>
        <h2>{tx("familyCourier.title")}</h2>
        <p className={s.notice}>
          {unavailable}. {tx("familyCourier.afterApproval")}
        </p>
      </section>
    );
  if (!data) return null;
  return (
    <section className={s.card} aria-label={tx("familyCourier.title")}>
      <h2>{tx("familyCourier.title")}</h2>
      <p className={s.muted}>
        {tx("familyCourier.intro", { family: data.familyName })}
      </p>
      <Message error={error} success={success} />
      {data.couriers.length > 0 && (
        <ul
          className={s.courierList}
          aria-label={tx("familyCourier.listLabel")}
        >
          {data.couriers.map((k) => (
            <li key={k.id} className={s.card}>
              <h3>{k.name}</h3>
              <PrivateCourierBadge family={data.familyName} />
              <p>
                <bdi dir="ltr">{k.phone}</bdi> ·{" "}
                {k.vehicle === "motorcycle" ? "🛵" : "🚗"} {k.carType}
              </p>
              <p>
                {k.status === "approved"
                  ? k.active
                    ? tx("familyCourier.active")
                    : tx("familyCourier.paused")
                  : k.status === "pending"
                    ? tx("familyCourier.pending")
                    : k.status === "rejected"
                      ? tx("familyCourier.rejected")
                      : k.stoppedByAdmin
                        ? tx("familyCourier.stoppedByAdmin")
                        : tx("familyCourier.suspended")}
                {k.status === "approved" && !k.joined && (
                  <small className={s.muted}>
                    {" "}
                    · {tx("familyCourier.notJoined")}
                  </small>
                )}
              </p>
              {(k.status === "approved" || k.status === "pending") && (
                <button
                  type="button"
                  className={s.buttonSecondary}
                  onClick={() => stop(k)}
                >
                  {tx("familyCourier.stop")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <form className={s.form} onSubmit={add} noValidate>
        <h3>{tx("familyCourier.formTitle")}</h3>
        <div className={s.grid}>
          <label className={s.field}>
            {tx("familyCourier.name")}
            <input
              name="name"
              required
              minLength={2}
              maxLength={120}
              value={typedName}
              onChange={(e) => setTypedName(e.target.value)}
            />
          </label>
          <label className={s.field}>
            {tx("familyCourier.phone")}
            <input
              name="phone"
              required
              inputMode="tel"
              dir="ltr"
              maxLength={40}
              placeholder="05xxxxxxxx"
              autoComplete="off"
            />
          </label>
        </div>
        <NationalityField />
        <fieldset className={s.vehicleChoice}>
          <legend>{tx("familyCourier.vehicle")}</legend>
          {(
            [
              ["car", tx("familyCourier.car")],
              ["motorcycle", tx("familyCourier.motorcycle")],
            ] as const
          ).map(([id, label]) => (
            <label key={id}>
              <input
                type="radio"
                name="vehicle"
                value={id}
                checked={vehicle === id}
                onChange={() => setVehicle(id)}
              />
              {label}
            </label>
          ))}
        </fieldset>
        {vehicle === "car" && (
          <div className={s.grid}>
            <label className={s.field}>
              {tx("familyCourier.carModel")}
              <input
                name="carModel"
                required
                minLength={2}
                maxLength={60}
                placeholder={tx("familyCourier.carModelHint")}
              />
            </label>
            <label className={s.field}>
              {tx("familyCourier.carColor")}
              <input
                name="carColor"
                required
                minLength={2}
                maxLength={30}
                placeholder={tx("familyCourier.carColorHint")}
              />
            </label>
          </div>
        )}
        <label className={s.pledge}>
          <input
            type="checkbox"
            name="pledge"
            required
            data-label={tx("familyCourier.pledgeLabel")}
            data-reason={tx("familyCourier.pledgeRequired")}
          />
          <span>
            <strong>{tx("familyCourier.pledgeTitle")}</strong>{" "}
            {tx("familyCourier.pledge", {
              name: typedName.trim() || tx("familyCourier.pledgeNoName"),
            })}
          </span>
        </label>
        <FormIssues issues={issues} />
        <button className={s.button} disabled={busy}>
          {busy ? tx("familyCourier.saving") : tx("familyCourier.submit")}
        </button>
      </form>
    </section>
  );
}

/** صفحة «مندوبي الخاص» في لوحة الأسرة. */
export function FamilyCouriersPage() {
  const { txb } = useTx();
  const session = useSession();
  return (
    <AccountShell>
      <h1>
        <T k="familyCourier.title" />
      </h1>
      <Guard {...session} />
      {session.user && <FamilyCouriers />}
      <p>
        <Link href="/couriers">{txb("x.courier.myPage.approvedLink")}</Link>
      </p>
    </AccountShell>
  );
}

/**
 * «تجمع المندوبين»: الأسرة ترى مندوبها الخاص والعامين في تغطيتها، والعميل يرى العامين فقط
 * ويتفق مع أحدهم. وإن جاء العميل من طلبه (?order=) يختار المندوب لتوصيله مباشرة.
 */
export function CouriersDirectory() {
  const { txb: tx } = useTx();
  const session = useSession();
  const family = isFamilyAccount(session.user);
  const [orderId, setOrderId] = useState("");
  const [chosen, setChosen] = useState("");
  useEffect(() => {
    setOrderId(new URLSearchParams(window.location.search).get("order") ?? "");
  }, []);
  const [cities, setCities] = useState<City[]>([]);
  const [city, setCity] = useState("");
  const [region, setRegion] = useState("");
  const [list, setList] = useState<Card[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  useEffect(() => {
    if (!session.user) return;
    api<{
      cities: City[];
      profile: { cityId?: string } | null;
    }>("/api/producer/profile")
      // القائمة محصورة أصلًا في تغطية الأسرة (المدينة ومراكزها)؛ التصفية اختيارية.
      .then((d) => setCities(d.cities))
      .catch(() => {});
  }, [session.user?.id]);
  useEffect(() => {
    if (!session.user) return;
    const q = new URLSearchParams();
    if (city) q.set("city", city);
    else if (region) q.set("region", region);
    api<{ couriers: Card[] }>(`/api/couriers?${q}`)
      .then((d) => {
        setList(d.couriers);
        setError("");
      })
      .catch((e) => setError((e as Error).message));
  }, [session.user?.id, city, region]);
  async function choose(courier: Card) {
    setBusy(courier.id);
    setError("");
    try {
      const d = await api<{ courierName: string }>("/api/orders/courier", {
        method: "PUT",
        saved: "toast.courierChosen",
        body: JSON.stringify({ orderId, courierUserId: courier.userId }),
      });
      setChosen(d.courierName);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  async function chat(courier: Card) {
    setBusy(courier.id);
    try {
      const d = await api<{ id: string }>("/api/conversations", {
        method: "POST",
        body: JSON.stringify({ courier: courier.userId }),
      });
      window.location.assign(`/messages?c=${encodeURIComponent(d.id)}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy("");
    }
  }
  const regions = [
    ...new Map(cities.map((c) => [c.regionId, c.regionName])).entries(),
  ];
  const priceText = (v: number | null) =>
    v === null
      ? tx("x.courier.dir.byAgreement")
      : `${v} ${tx("x.courier.sar")}`;
  return (
    <AccountShell>
      <h1>
        <T k="x.courier.dir.title" />
      </h1>
      <Guard {...session} />
      {session.user && family && <FamilyCouriers />}
      {family ? (
        <p className={s.muted}>
          <T k="x.courier.dir.introFamily" />
        </p>
      ) : (
        <p className={s.muted}>
          <T k="x.courier.dir.introCustomer" />
        </p>
      )}
      {!family && orderId && !chosen && (
        <p className={s.notice}>
          <T k="x.courier.dir.choosing" />
        </p>
      )}
      {chosen && (
        <p role="status" className={s.notice}>
          <T k="x.courier.dir.chosen" vars={{ name: chosen }} />{" "}
          <Link href="/orders">{tx("x.courier.dir.backToOrders")}</Link>
        </p>
      )}
      <div className={s.grid}>
        <label className={s.field}>
          {tx("x.courier.dir.region")}
          <select
            value={region}
            onChange={(e) => {
              setRegion(e.target.value);
              setCity("");
            }}
          >
            <option value="">{tx("x.courier.dir.allRegions")}</option>
            {regions.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className={s.field}>
          {tx("x.courier.dir.city")}
          <select value={city} onChange={(e) => setCity(e.target.value)}>
            <option value="">{tx("x.courier.dir.allCities")}</option>
            {cities
              .filter((c) => !region || c.regionId === region)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
        </label>
      </div>
      <Message error={error} />
      {list === null && !error ? (
        <p role="status">
          <T k="x.courier.dir.loading" />
        </p>
      ) : list && list.length === 0 ? (
        <p className={s.notice}>
          {family
            ? tx("x.courier.dir.emptyFamily")
            : tx("x.courier.dir.emptyCustomer")}
        </p>
      ) : (
        <ul
          className={s.courierList}
          aria-label={tx("x.courier.dir.listLabel")}
        >
          {list?.map((k) => (
            <li key={k.id} className={s.card}>
              <h2>{k.name}</h2>
              {k.familyName && <PrivateCourierBadge family={k.familyName} />}
              <Stars
                value={k.ratingAverage ?? null}
                count={k.ratingCount ?? 0}
                size={14}
              />
              <p>
                🚗 {k.carType} · {k.cityName}
              </p>
              <ul
                className={s.courierPrices}
                aria-label={tx("x.courier.dir.pricesLabel", { name: k.name })}
              >
                <li>
                  {tx("x.courier.dir.inCity")}{" "}
                  <strong>{priceText(k.cityPrice ?? null)}</strong>
                </li>
                {(k.centers ?? []).map((x) => (
                  <li key={x.name}>
                    {x.name}: <strong>{priceText(x.price)}</strong>
                  </li>
                ))}
              </ul>
              <div className={s.actions}>
                {!family && orderId && !chosen && (
                  <button
                    type="button"
                    className={s.button}
                    disabled={busy === k.id}
                    onClick={() => choose(k)}
                  >
                    {tx("x.courier.dir.choose")}
                  </button>
                )}
                <button
                  type="button"
                  className={family || !orderId ? s.button : s.buttonSecondary}
                  disabled={busy === k.id}
                  onClick={() => chat(k)}
                >
                  {tx("x.courier.dir.chat")}
                </button>
                {k.phone && (
                  <a className={s.contact} href={`tel:+${intl(k.phone)}`}>
                    {tx("x.courier.call")}
                  </a>
                )}
                {k.whatsapp && (
                  <a
                    className={s.contact}
                    href={`https://wa.me/${intl(k.whatsapp)}?text=${encodeURIComponent(`${tx(family ? "wa.courier.family" : "wa.courier.customer")}\n${SITE_URL}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {tx("x.courier.whatsapp")}
                  </a>
                )}
                <DirectoryButton target={{ courier: k.id }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </AccountShell>
  );
}

type AdminCourier = {
  id: string;
  name: string;
  phone: string;
  carType: string;
  cityName: string;
  nationality: string | null;
  documentId: string | null;
  nationalId: string;
  status: Courier["status"];
  reviewReason: string | null;
  familyName: string | null;
};

/** الإدارة: اعتماد المندوبين (رقم الهوية وصورتها للمراجعة فقط). */
export function AdminCouriers({
  onChanged,
  onlyPending = true,
}: {
  onChanged?: () => void;
  onlyPending?: boolean;
}) {
  const { tx } = useTx();
  const [list, setList] = useState<AdminCourier[] | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const load = () =>
    api<{ couriers: AdminCourier[] }>("/api/admin/couriers")
      .then((d) => setList(d.couriers))
      .catch((e) => {
        setList([]);
        setError((e as Error).message);
      });
  useEffect(() => {
    load();
  }, []);
  const shown = (list ?? []).filter(
    (k) => !onlyPending || k.status === "pending",
  );
  async function decide(id: string, e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setError("");
    setSuccess("");
    try {
      await api(`/api/admin/couriers/${encodeURIComponent(id)}/review`, {
        method: "POST",
        saved: (() => {
          const name = list?.find((k) => k.id === id)?.name ?? "";
          return (
            (
              {
                approved: `اعتُمد المندوب «${name}»`,
                rejected: `رُفض طلب المندوب «${name}» وأُبلغ بالسبب`,
                suspended: `أُوقف المندوب «${name}»`,
              } as Record<string, string>
            )[String(f.get("decision"))] ?? "حُفظ قرار مراجعة المندوب"
          );
        })(),
        body: JSON.stringify({
          decision: f.get("decision"),
          reason: f.get("reason"),
        }),
      });
      setSuccess(tx("adminCourier.saved"));
      await load();
      onChanged?.();
    } catch (err) {
      setError((err as Error).message);
      // اعتمده مشرف آخر: تُحدَّث القائمة.
      if ((err as { status?: number }).status === 409) {
        await load();
        onChanged?.();
      }
    }
  }
  return (
    <section aria-label={tx("adminCourier.region")}>
      <h2>{tx("adminCourier.title")}</h2>
      <Message error={error} success={success} />
      {list === null ? (
        <p role="status">{tx("adminCourier.loading")}</p>
      ) : shown.length === 0 ? (
        <p className={s.notice}>
          {onlyPending
            ? tx("adminCourier.nonePending")
            : tx("adminCourier.none")}
        </p>
      ) : (
        shown.map((k) => (
          <article key={k.id} className={s.card}>
            <h3>{k.name}</h3>
            {k.familyName && <PrivateCourierBadge family={k.familyName} />}
            <p>
              <bdi dir="ltr">{k.phone}</bdi> · {k.cityName} · 🚗 {k.carType}
            </p>
            <p>
              {tx("courier.nationality")}:{" "}
              {k.nationality ?? tx("courier.nationality.none")}
            </p>
            {k.familyName ? (
              <p>{tx("adminCourier.byFamily")}</p>
            ) : (
              <p>
                {tx("adminCourier.nationalId")} <bdi>{k.nationalId}</bdi>
              </p>
            )}
            {k.documentId && (
              <a
                href={`/api/documents/${encodeURIComponent(k.documentId)}`}
                target="_blank"
                rel="noopener"
              >
                {tx("adminCourier.idImage")}
              </a>
            )}
            {k.reviewReason && (
              <p>{tx("adminCourier.lastNote", { note: k.reviewReason })}</p>
            )}
            <form className={s.form} onSubmit={(e) => decide(k.id, e)}>
              <CourierDecisionFields />
              <button className={s.button}>{tx("adminCourier.save")}</button>
            </form>
          </article>
        ))
      )}
    </section>
  );
}

type Delivery = {
  orderId: string;
  status: "assigned" | "delivered";
  product: string | null;
  quantity: number;
  startDate: string;
  family: string;
  familyPhone: string;
  pickupLocation: string;
  customerName: string;
  customerPhone: string;
  deliveryLocation: string | null;
  /** اختاره العميل من «تجمع المندوبين» (لا الأسرة). */
  byCustomer?: boolean;
};
/** «طلبات التوصيل»: موقع الأسرة لاستلام الطلب وموقع العميل لتوصيله. */
function CourierDeliveries() {
  const { txb } = useTx();
  const [list, setList] = useState<Delivery[] | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState("");
  const load = () =>
    api<{ deliveries: Delivery[] }>("/api/courier/deliveries")
      .then((d) => setList(d.deliveries))
      .catch((e) => {
        setList([]);
        setError((e as Error).message);
      });
  useEffect(() => {
    load();
  }, []);
  async function delivered(id: string) {
    if (!(await askConfirm(txb("x.courier.deliveries.confirm")))) return;
    setBusy(id);
    setError("");
    try {
      await api("/api/courier/deliveries", {
        method: "PUT",
        saved: "toast.deliveryUpdated",
        body: JSON.stringify({ orderId: id }),
      });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  return (
    <section className={s.card} aria-label={txb("x.courier.deliveries.title")}>
      <h2>
        <T k="x.courier.deliveries.title" />
      </h2>
      <Message error={error} />
      {list === null ? (
        <p role="status">
          <T k="x.courier.deliveries.loading" />
        </p>
      ) : list.length === 0 ? (
        <p className={s.muted}>
          <T k="x.courier.deliveries.empty" />
        </p>
      ) : (
        list.map((d) => (
          <article key={d.orderId} className={s.courierAssign}>
            <h3>
              {d.product ?? txb("x.courier.deliveries.order")} — {d.quantity}
              {d.status === "delivered"
                ? ` · ${txb("x.courier.deliveries.deliveredMark")}`
                : ""}
            </h3>
            <p className={s.muted}>
              {d.byCustomer
                ? txb("x.courier.deliveries.byCustomer")
                : txb("x.courier.deliveries.byFamily")}
            </p>
            <p>
              {txb("x.courier.deliveries.familyLabel")} {d.family}{" "}
              <a className={s.contact} href={`tel:${d.familyPhone}`}>
                {txb("x.courier.deliveries.callFamily")}
              </a>
            </p>
            <LocationLink
              label={txb("x.courier.deliveries.pickup")}
              location={d.pickupLocation}
            />
            <p>
              {txb("x.courier.deliveries.customerLabel")} {d.customerName}{" "}
              <a className={s.contact} href={`tel:${d.customerPhone}`}>
                {txb("x.courier.deliveries.callCustomer")}
              </a>{" "}
              <OrderChatButton
                orderId={d.orderId}
                courier
                label={txb("x.courier.deliveries.chatCustomer")}
                className={s.contact}
              />
            </p>
            {d.deliveryLocation ? (
              <LocationLink
                label={txb("x.courier.deliveries.dropoff")}
                location={d.deliveryLocation}
              />
            ) : (
              <p className={s.muted}>
                <T k="x.courier.deliveries.noLocation" />
              </p>
            )}
            {d.status === "assigned" && (
              <button
                type="button"
                className={s.button}
                disabled={busy === d.orderId}
                onClick={() => delivered(d.orderId)}
              >
                {txb("x.courier.deliveries.done")}
              </button>
            )}
          </article>
        ))
      )}
    </section>
  );
}

/** القرار والملاحظة: الملاحظة اختيارية عند الاعتماد، ومطلوبة عند طلب الاستكمال أو الإيقاف. */
function CourierDecisionFields() {
  const { tx } = useTx();
  const [decision, setDecision] = useState("");
  const approve = decision === "approved";
  return (
    <>
      <label className={s.field}>
        <span className="sr-only">{tx("adminCourier.decision")}</span>
        <select
          name="decision"
          required
          value={decision}
          onChange={(e) => setDecision(e.target.value)}
        >
          <option value="" disabled>
            {tx("adminCourier.choose")}
          </option>
          <option value="approved">{tx("adminCourier.approve")}</option>
          <option value="rejected">{tx("adminCourier.reject")}</option>
          <option value="suspended">{tx("adminCourier.suspend")}</option>
        </select>
      </label>
      <label className={s.field}>
        {approve
          ? tx("adminCourier.noteOptional")
          : tx("adminCourier.noteRequired")}
        <textarea
          name="reason"
          required={!approve}
          minLength={approve ? undefined : 5}
          maxLength={2000}
        />
      </label>
    </>
  );
}
