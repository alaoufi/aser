"use client";
import { askConfirm } from "@/components/public/confirm-host";
import { collectIssues, FormIssues, type FormIssue } from "./form-issues";
import { LocationInput } from "./location-share";
import { DateParts } from "./date-parts";
import { categoryLabel } from "@/lib/category-label";
import { LocationFields } from "@/components/public/location-fields";
import { useEffect, useRef, useState } from "react";
import { FamilyInsightsCard } from "./family-insights";
import Link from "next/link";
import type { Category, City, SessionUser } from "@/lib/types";
import {
  AdvancedFields,
  advancedPayload,
  type AdvancedProfile,
} from "./profile-advanced";
import { CookingAvailability } from "./cooking-availability";
import { FulfillmentCard } from "./fulfillment";
import { ContactVisibilityCard } from "./contact-visibility";
import { BrandCard } from "./brand-card";
import { useTx } from "@/components/site-texts";
import type { SiteTextKey } from "@/lib/site-texts";
import { FamilyTableCard } from "./family-table-card";
import { DeleteAccountSection } from "./delete-account";
import { CertificateCard } from "./certificate-card";
import { stopPushOnLogout } from "@/components/public/push-setup";
import { ShareButton } from "@/components/public/share-button";
import {
  AccountShell,
  Guard,
  LoginForm,
  Message,
  api,
  isFamilyAccount,
  s,
  useSession,
  warmApi,
} from "./shared";
import { FAMILY_STATUS_CHANGED, FamilyStatusBanner } from "./family-status";
import { DeliveryScopeFields, readDeliveryScope } from "./delivery-scope";
import { CoverageAreasEditor } from "./coverage";
import type {
  CoverageArea,
  CoverageNode,
  CustomCoverageArea,
} from "@/server/coverage";
type Profile = AdvancedProfile & {
  id?: string;
  deliveryScope?: "coverage" | "kingdom";
  shippingFee?: number | null;
  name: string;
  tradeName?: string | null;
  description?: string;
  cityId: string;
  neighborhood?: string;
  phone: string;
  whatsapp?: string;
  delivery: boolean;
  pickup: boolean;
  categoryIds: string[];
  documentType?: string;
  documentId?: string;
  documentNumber?: string;
  documentExpiresAt?: string;
  status?: string;
  reviewReason?: string;
  nationalId?: string | null;
  workLocation?: string | null;
  /** تعهدت بتقديم المستندات حتى هذا التاريخ (قرار المالك 2026-11-26). */
  docs_due_at?: string | null;
  /** منتجاتها مخفية حتى ترفع المستندات (قرار المالك 2026-11-26). */
  docs_hidden_at?: string | null;
};
// المرفق اختياري: التسجيل يُقبل دونه، والإدارة تفعّل الحساب وتطلب النواقص في ملاحظتها.
const documentTypes: [string, SiteTextKey][] = [
  [
    "producer_certificate",
    "x.familyProfile.profile.docType.producerCertificate",
  ],
  ["national_id", "x.familyProfile.profile.docType.nationalId"],
  ["freelance", "x.familyProfile.profile.docType.freelance"],
  [
    "commercial_registration",
    "x.familyProfile.profile.docType.commercialRegistration",
  ],
  ["other_document", "x.familyProfile.profile.docType.otherDocument"],
];
const pickType = (type?: string) =>
  documentTypes.some(([id]) => id === type) ? type! : "producer_certificate";
export function ProfileForm({
  registration = false,
  part = "all",
}: {
  registration?: boolean;
  /**
   * «home»: رئيسية لوحة الأسرة (حالة الطبخ والأقسام والتغطية)، والنموذج فقط لمن لم يسجّل أسرته.
   * «data»: نموذج «بيانات الأسرة» داخل تبويب «هوية الأسرة». «all»: التسجيل (كل شيء).
   */
  part?: "all" | "home" | "data";
}) {
  const session = useSession();
  const { tx, txb } = useTx();
  const [verified, setVerified] = useState<SessionUser | null>(null);
  const user = verified || session.user;
  const [profile, setProfile] = useState<Profile | null>(null),
    [categories, setCategories] = useState<Category[]>([]),
    [cities, setCities] = useState<City[]>([]);
  const [loaded, setLoaded] = useState(false),
    [extrasOpen, setExtrasOpen] = useState(false),
    [documentId, setDocumentId] = useState(""),
    [documentType, setDocumentType] = useState("producer_certificate"),
    // طريقة التسليم: موقع العمل مطلوب فقط مع التسليم المباشر (قرار المالك 2026-11-27).
    [pickupChosen, setPickupChosen] = useState<boolean | null>(null),
    [deliveryChosen, setDeliveryChosen] = useState<boolean | null>(null);
  // مناطق التوصيل عند التسجيل: أكثر من حي وأكثر من مركز (قرار المالك 2026-12-07).
  const [coverageNodes, setCoverageNodes] = useState<CoverageNode[] | null>(
      null,
    ),
    [coverageAreas, setCoverageAreas] = useState<CoverageArea[]>([]),
    [customCoverage, setCustomCoverage] = useState<CustomCoverageArea[]>([]);
  const askCoverage = !profile && deliveryChosen === true;
  useEffect(() => {
    if (!askCoverage || coverageNodes) return;
    api<{ nodes: CoverageNode[] }>("/api/coverage")
      .then((d) => setCoverageNodes(d.nodes))
      .catch(() => setCoverageNodes([]));
  }, [askCoverage, coverageNodes]);
  // التعهد بالمستندات: للتسجيل الجديد أو لطلب ما زال بانتظار الاعتماد (قرار المالك 2026-11-26).
  const pledgeShown = !profile || profile.status === "pending";
  // التسجيل (قرار المالك 2026-11-29): «إرفاق مستندات» (الرخصة وتاريخ انتهائها إلزاميان) أو «أحتاج مهلة»
  // (التعهد بتقديمها خلال 15 يومًا، ولا يُطلب ملف ولا تاريخ).
  const [docChoice, setDocChoice] = useState<"" | "attach" | "later">("");
  useEffect(() => {
    if (!profile) return;
    setDocChoice(
      profile.documentId ? "attach" : profile.docs_due_at ? "later" : "",
    );
  }, [profile?.documentId, profile?.docs_due_at]);
  const attaching = !pledgeShown || docChoice === "attach";
  // الأسرة الجديدة: بحسب اختيارها؛ والقائمة: بحسب طرق التسليم المحفوظة.
  const needsLocation = profile
    ? profile.pickup !== false
    : (pickupChosen ?? true);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState("");
  const [nameTaken, setNameTaken] = useState("");
  const [issues, setIssues] = useState<FormIssue[]>([]);
  const nameTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const uploaded = useRef<{ file: File; type: string; id: string } | null>(
    null,
  );
  async function load() {
    const d = await api<{
      profile: Profile | null;
      categories: Category[];
      cities: City[];
    }>("/api/producer/profile");
    setProfile(d.profile);
    setCategories(d.categories);
    setCities(d.cities);
    setDocumentId(d.profile?.documentId || "");
    setDocumentType(pickType(d.profile?.documentType));
  }
  useEffect(() => {
    if (!user) return;
    load()
      .catch((e) => setError(e.message))
      .finally(() => setLoaded(true));
  }, [user?.id]);
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!user) return;
    setError("");
    setSuccess("");
    const form = e.currentTarget;
    // النواقص كلها في رسالة واحدة واضحة قبل الإرسال.
    const found = collectIssues(form);
    const categoryChecks = form.querySelectorAll<HTMLInputElement>(
      'input[name="categoryIds"]',
    );
    if (
      categoryChecks.length &&
      !Array.from(categoryChecks).some((c) => c.checked)
    )
      found.push({
        label: txb("x.familyProfile.profile.issue.categoriesLabel"),
        reason: txb("x.familyProfile.profile.issue.categoriesReason"),
        target: categoryChecks[0].id || undefined,
      });
    if (nameTaken)
      found.push({
        label: txb("x.familyProfile.profile.tradeName"),
        reason: nameTaken,
        target: "family-trade-name",
      });
    setIssues(found);
    if (found.length) return;
    const f = new FormData(form);
    let optional: Record<string, unknown> = {};
    const categoryIds = f.getAll("categoryIds").map(String);
    if (!profile && !categoryIds.length) {
      setError(txb("x.familyProfile.profile.error.pickCategory"));
      return;
    }
    try {
      if (extrasOpen) {
        optional = {
          ...advancedPayload(f, txb),
          description: f.get("description"),
          neighborhood: f.get("neighborhood"),
          whatsapp: f.get("whatsapp"),
          documentNumber: f.get("documentNumber") || null,
        };
      }
    } catch (e) {
      setError((e as Error).message);
      return;
    }
    // «أحتاج مهلة» لا يرسل ملفًا ولا تاريخًا؛ «إرفاق مستندات» يلزم الملف وتاريخ انتهاء الرخصة.
    const later = pledgeShown && docChoice === "later";
    const rawFile = f.get("file");
    const file = later ? null : rawFile;
    const hasFile = file instanceof File && file.size > 0;
    const expiresAt = later
      ? null
      : String(f.get("documentExpiresAt") ?? "") || null;
    if (pledgeShown && !docChoice) {
      setError(tx("docs.choose"));
      return;
    }
    if (pledgeShown && docChoice === "attach" && !documentId && !hasFile) {
      setError(tx("docs.fileRequired"));
      return;
    }
    // «انتهاء الرخصة» إلزامي مع المستند (قرار المالك 2026-11-29).
    if (!later && (documentId || hasFile) && !expiresAt) {
      setError(tx("license.expiryRequired"));
      return;
    }
    setBusy(true);
    try {
      let savedDocument = documentId;
      if (hasFile && file instanceof File) {
        if (
          file.size > 10 * 1024 * 1024 ||
          !["application/pdf", "image/jpeg", "image/png"].includes(file.type)
        )
          throw Error(txb("x.familyProfile.profile.error.fileType"));
        if (
          uploaded.current?.file === file &&
          uploaded.current.type === documentType
        )
          savedDocument = uploaded.current.id;
        else {
          const uploadForm = new FormData();
          uploadForm.set("file", file);
          uploadForm.set("type", documentType);
          const d = await api<{ id: string }>("/api/documents", {
            method: "POST",
            saved: false,
            body: uploadForm,
          });
          savedDocument = d.id;
          uploaded.current = { file, type: documentType, id: d.id };
          setDocumentId(d.id);
          const input =
            form.querySelector<HTMLInputElement>('input[name="file"]');
          if (input) input.value = "";
        }
      }
      const saved = await api<{ status: string }>("/api/producer/profile", {
        method: "POST",
        saved: "toast.profileSaved",
        body: JSON.stringify({
          ...optional,
          ...(!profile ? { categoryIds } : {}),
          ...readDeliveryScope(f),
          name: f.get("name"),
          tradeName: String(f.get("tradeName") ?? "").trim(),
          phone: user.phone,
          cityId: f.get("cityId"),
          nationalId: f.get("nationalId"),
          ...(String(f.get("workLocation") ?? "").trim()
            ? { workLocation: f.get("workLocation") }
            : {}),
          ...(!profile
            ? {
                pickup: f.get("fulfillPickup") === "on",
                delivery: f.get("fulfillDelivery") === "on",
              }
            : {}),
          documentType,
          documentId: later ? null : savedDocument || null,
          ...(!later && savedDocument ? { documentExpiresAt: expiresAt } : {}),
          pledge: later,
        }),
      });
      // مناطق التوصيل المختارة عند التسجيل تُحفظ مع الملف.
      let coverageError = "";
      if (
        askCoverage &&
        readDeliveryScope(f).deliveryScope === "coverage" &&
        (coverageAreas.length || customCoverage.length)
      )
        await api("/api/producer/coverage", {
          method: "PUT",
          saved: false,
          body: JSON.stringify({
            areas: coverageAreas,
            customAreas: customCoverage.map(
              ({ cityNodeId, center, neighborhood, fee }) => ({
                cityNodeId,
                center,
                neighborhood,
                fee,
              }),
            ),
          }),
        }).catch((e: Error) => {
          coverageError = e.message;
        });
      await load();
      if (coverageError)
        setError(txb("reg.coverage.saveError", { error: coverageError }));
      setSuccess(
        (registration || !profile || profile.status === "pending") && later
          ? tx("pledge.success")
          : registration || !profile
            ? txb("x.familyProfile.profile.success.registered")
            : saved.status === "approved"
              ? // قرار المالك 2026-11-24: التعديل العادي لا يعيد الأسرة المعتمدة للمراجعة.
                txb("x.familyProfile.profile.success.savedVisible")
              : txb("x.familyProfile.profile.success.savedReview"),
      );
      await load().catch(() => {});
      window.dispatchEvent(new Event(FAMILY_STATUS_CHANGED));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!session.ready)
    return <p role="status">{txb("x.familyProfile.profile.loadingAccount")}</p>;
  if (!user)
    return registration ? (
      <LoginForm register onVerified={setVerified} />
    ) : (
      <Guard {...session} />
    );
  return (
    <>
      {part !== "data" && <FamilyStatusBanner />}
      {profile && part !== "data" && <CookingAvailability />}
      {profile && part === "all" && <FulfillmentCard />}
      {profile && part === "all" && <ContactVisibilityCard />}
      {profile && part === "all" && (
        <BrandCard name={profile.tradeName || profile.name} />
      )}
      {profile && part === "all" && <FamilyTableCard />}
      {profile && part !== "data" && (
        <Link className={s.button} href="/dashboard/coverage">
          {txb("x.familyProfile.profile.coverageLink")}
        </Link>
      )}
      {profile && part !== "data" && (
        <FamilyCategories
          categories={categories}
          selected={profile.categoryIds}
          onSaved={(ids) => setProfile({ ...profile, categoryIds: ids })}
        />
      )}
      {/* رئيسية اللوحة: بيانات الأسرة صارت في تبويب «هوية الأسرة»، ويبقى هنا نموذج التسجيل لمن لم يسجّل. */}
      {!(part === "home" && profile) && (
        <>
          <h1>
            {registration
              ? txb("x.familyProfile.profile.titleRegister")
              : txb("x.familyProfile.profile.titleData")}
          </h1>
          <p className={s.muted}>{tx("x.familyProfile.profile.intro")}</p>
          {profile?.docs_hidden_at && (
            <p className={s.notice} role="alert">
              {tx("docs.family.hidden")}
            </p>
          )}
          {profile?.docs_due_at && !profile.documentId && (
            <p className={s.notice} role="status">
              {tx("pledge.reminder", {
                date: new Date(profile.docs_due_at).toLocaleDateString(
                  "ar-SA-u-nu-latn",
                  { timeZone: "Asia/Riyadh" },
                ),
              })}
            </p>
          )}
          <Message error={error} success={success} />
          {!loaded ? (
            <p role="status">{txb("x.familyProfile.profile.loadingData")}</p>
          ) : (
            <form
              key={profile?.id || "new"}
              className={`${s.form} ${s.card}`}
              onSubmit={save}
              noValidate
            >
              <div className={s.grid}>
                <div className={s.field}>
                  <label htmlFor="family-trade-name">
                    {txb("x.familyProfile.profile.tradeName")}
                  </label>
                  <input
                    id="family-trade-name"
                    name="tradeName"
                    required
                    minLength={2}
                    maxLength={120}
                    defaultValue={profile?.tradeName || ""}
                    aria-describedby="trade-name-hint trade-name-taken"
                    aria-invalid={Boolean(nameTaken)}
                    onChange={(e) => {
                      setNameTaken("");
                      // تنبيه فوري إن كان الاسم مستخدمًا، بعد توقف الكتابة لحظة.
                      if (nameTimer.current) clearTimeout(nameTimer.current);
                      const name = e.currentTarget.value.trim();
                      if (name.length < 2) return;
                      nameTimer.current = setTimeout(() => {
                        api<{ available: boolean; message?: string }>(
                          `/api/producer/trade-name?name=${encodeURIComponent(name)}`,
                        )
                          .then((r) =>
                            setNameTaken(r.available ? "" : (r.message ?? "")),
                          )
                          .catch(() => {});
                      }, 500);
                    }}
                  />
                  <small id="trade-name-hint">
                    {tx("x.familyProfile.profile.tradeNameHint")}
                  </small>
                  <small
                    id="trade-name-taken"
                    aria-live="polite"
                    className={s.fieldError}
                  >
                    {nameTaken}
                  </small>
                </div>
                <div className={s.field}>
                  <label htmlFor="family-real-name">
                    {txb("x.familyProfile.profile.realName")}
                  </label>
                  <input
                    id="family-real-name"
                    name="name"
                    required
                    minLength={2}
                    maxLength={120}
                    defaultValue={profile?.name || user.name}
                    aria-describedby="name-hint"
                  />
                  <small id="name-hint">
                    {tx("x.familyProfile.profile.realNameHint")}
                  </small>
                </div>
                <label className={s.field}>
                  {txb("x.familyProfile.profile.nationalId")}
                  <input
                    name="nationalId"
                    inputMode="numeric"
                    dir="ltr"
                    required
                    minLength={10}
                    maxLength={10}
                    pattern="[0-9٠-٩۰-۹]{10}"
                    defaultValue={profile?.nationalId || ""}
                    autoComplete="off"
                  />
                </label>
                <label className={s.field}>
                  {txb("x.familyProfile.profile.phone")}
                  <input
                    name="phone"
                    type="tel"
                    dir="ltr"
                    value={user.phone}
                    readOnly
                    aria-describedby="verified-phone"
                  />
                  <small id="verified-phone">
                    {tx("x.familyProfile.profile.phoneVerified")}
                  </small>
                </label>
              </div>
              <fieldset>
                <legend>{tx("docs.legend")}</legend>
                {pledgeShown && (
                  <div
                    className={s.docChoice}
                    role="radiogroup"
                    aria-label={tx("docs.legend")}
                  >
                    {(
                      [
                        ["attach", "docs.attach"],
                        ["later", "docs.later"],
                      ] as const
                    ).map(([id, key]) => (
                      <label key={id}>
                        <input
                          type="radio"
                          name="docChoice"
                          value={id}
                          checked={docChoice === id}
                          onChange={() => setDocChoice(id)}
                        />
                        {tx(key)}
                      </label>
                    ))}
                  </div>
                )}
                {pledgeShown && docChoice === "later" && (
                  <p className={s.notice}>{tx("pledge.label")}</p>
                )}
                {attaching && (
                  <p className={s.muted}>{tx("docs.attachHint")}</p>
                )}
                {attaching && (
                  <div className={s.grid}>
                    <label className={s.field}>
                      {txb("x.familyProfile.profile.docTypeLabel")}
                      <select
                        value={documentType}
                        onChange={(e) => {
                          setDocumentType(e.target.value);
                          setDocumentId("");
                          uploaded.current = null;
                        }}
                      >
                        {documentTypes.map(([id, labelKey]) => (
                          <option key={id} value={id}>
                            {txb(labelKey)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className={s.field}>
                      {txb("x.familyProfile.profile.fileLabel")}
                      <input
                        name="file"
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        disabled={busy}
                        required={pledgeShown && !documentId}
                        data-label={tx("docs.fileLabel")}
                        data-reason={tx("docs.fileRequired")}
                      />
                      <small>{tx("x.familyProfile.profile.fileHint")}</small>
                    </label>
                    {/* «انتهاء الرخصة» إلزامي مع المستند (قرار المالك 2026-11-29). */}
                    <div className={s.field}>
                      <DateParts
                        name="documentExpiresAt"
                        label={tx("license.field")}
                        required={pledgeShown}
                        defaultValue={profile?.documentExpiresAt}
                        fromYear={new Date().getFullYear() - 1}
                        toYear={new Date().getFullYear() + 15}
                      />
                      <small>{tx("license.hint")}</small>
                    </div>
                  </div>
                )}
              </fieldset>
              {documentId && (
                <a
                  href={`/api/documents/${encodeURIComponent(documentId)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {txb("x.familyProfile.profile.viewDocument")}
                </a>
              )}
              <fieldset>
                <legend>
                  {txb("x.familyProfile.profile.workLocationLegend")}
                </legend>
                <div className={s.grid}>
                  <LocationFields
                    cities={cities}
                    defaultCity={profile?.cityId}
                    cityName="cityId"
                    regionName="regionId"
                    required
                    className={s.field}
                  />
                </div>
                {!profile && (
                  <fieldset>
                    <legend>{txb("fulfill.legend")}</legend>
                    <div className={s.checks}>
                      <label>
                        <input
                          type="checkbox"
                          name="fulfillPickup"
                          checked={pickupChosen ?? true}
                          onChange={(e) => setPickupChosen(e.target.checked)}
                        />
                        {txb("fulfill.pickup")}
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          name="fulfillDelivery"
                          checked={deliveryChosen ?? false}
                          onChange={(e) => setDeliveryChosen(e.target.checked)}
                        />
                        {txb("fulfill.delivery")}
                      </label>
                    </div>
                  </fieldset>
                )}
                <LocationInput
                  name="workLocation"
                  label={txb("x.familyProfile.profile.workLocationLabel")}
                  hint={
                    needsLocation
                      ? txb("loc.hintWork")
                      : txb("fulfill.locationOptional")
                  }
                  defaultValue={profile?.workLocation || ""}
                  required={needsLocation}
                />
                <p className={s.muted}>
                  {tx("x.familyProfile.profile.privacyNote")}
                </p>
              </fieldset>
              {!profile && (
                <fieldset>
                  <legend>
                    {txb("x.familyProfile.profile.categoriesLegend")}
                  </legend>
                  <div className={s.checks}>
                    {categories.map((c) => (
                      <label key={c.id}>
                        <input
                          name="categoryIds"
                          type="checkbox"
                          value={c.id}
                          id={"cat-" + c.id}
                        />
                        {categoryLabel(c, categories)}
                      </label>
                    ))}
                  </div>
                  <small>{tx("x.familyProfile.profile.categoriesHint")}</small>
                </fieldset>
              )}
              {askCoverage && (
                <fieldset data-testid="register-coverage">
                  <legend>{txb("reg.coverage.legend")}</legend>
                  <p className={s.muted}>{txb("reg.coverage.hint")}</p>
                  {coverageNodes === null ? (
                    <p role="status">{txb("reg.coverage.loading")}</p>
                  ) : (
                    <CoverageAreasEditor
                      nodes={coverageNodes}
                      areas={coverageAreas}
                      setAreas={setCoverageAreas}
                      customAreas={customCoverage}
                      setCustomAreas={setCustomCoverage}
                    />
                  )}
                </fieldset>
              )}
              <DeliveryScopeFields
                defaultScope={profile?.deliveryScope ?? "coverage"}
                defaultFee={profile?.shippingFee ?? null}
              />
              <details
                open={extrasOpen}
                onToggle={(e) => setExtrasOpen(e.currentTarget.open)}
              >
                <summary>
                  {txb("x.familyProfile.profile.extrasSummary")}
                </summary>
                {extrasOpen && (
                  <div className={s.form} style={{ marginTop: 16 }}>
                    <div className={s.grid}>
                      <label className={s.field}>
                        {txb("x.familyProfile.profile.documentNumber")}
                        <input
                          name="documentNumber"
                          maxLength={100}
                          defaultValue={profile?.documentNumber}
                        />
                      </label>
                      <label className={s.field}>
                        {txb("x.familyProfile.profile.whatsapp")}
                        <input
                          name="whatsapp"
                          type="tel"
                          dir="ltr"
                          defaultValue={profile?.whatsapp}
                        />
                      </label>
                      <label className={s.field}>
                        {txb("x.familyProfile.profile.neighborhood")}
                        <input
                          name="neighborhood"
                          maxLength={120}
                          defaultValue={profile?.neighborhood}
                        />
                      </label>
                    </div>
                    <label className={s.field}>
                      {txb("x.familyProfile.profile.description")}
                      <textarea
                        name="description"
                        maxLength={2000}
                        defaultValue={profile?.description}
                      />
                    </label>
                    <AdvancedFields profile={profile} cities={cities} />
                  </div>
                )}
              </details>
              <FormIssues issues={issues} />
              <button className={s.button} disabled={busy}>
                {busy
                  ? txb("x.familyProfile.common.saving")
                  : profile?.status === "approved"
                    ? txb("x.familyProfile.profile.save")
                    : txb("x.familyProfile.profile.saveAndReview")}
              </button>
            </form>
          )}
        </>
      )}
    </>
  );
}
/** أقسام منتجات الأسرة: تُعدَّل في أي وقت دون إعادة الملف للمراجعة. */
function FamilyCategories({
  categories,
  selected,
  onSaved,
}: {
  categories: Category[];
  selected: string[];
  onSaved: (ids: string[]) => void;
}) {
  const { tx, txb } = useTx();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState("");
  const feedback = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (success || error)
      feedback.current?.scrollIntoView({ block: "nearest" });
  }, [success, error]);
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const ids = new FormData(e.currentTarget).getAll("categoryIds").map(String);
    setError("");
    setSuccess("");
    if (!ids.length) {
      setError(txb("x.familyProfile.categories.error.pickOne"));
      return;
    }
    setBusy(true);
    const put = (removeProducts?: boolean) =>
      api<{ categoryIds: string[] }>("/api/producer/categories", {
        method: "PUT",
        saved: "toast.categoriesSaved",
        body: JSON.stringify({
          categoryIds: ids,
          ...(removeProducts ? { removeProducts } : {}),
        }),
      });
    try {
      let d: { categoryIds: string[] };
      try {
        d = await put();
      } catch (err) {
        // إزالة قسم عليه منتجات: تأكيد صريح، ثم تُحذف منتجاته (أغلبها وقتية لأيام).
        const e = err as Error & { data?: { confirm?: boolean } };
        if (!e.data?.confirm) throw err;
        if (!(await askConfirm(e.message))) {
          setError(txb("x.familyProfile.categories.error.cancelled"));
          return;
        }
        d = await put(true);
      }
      onSaved(d.categoryIds);
      setSuccess(txb("x.familyProfile.categories.saved"));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      aria-label={txb("x.familyProfile.categories.title")}
      id="family-categories"
    >
      <form className={`${s.form} ${s.card}`} onSubmit={save}>
        <h2>{txb("x.familyProfile.categories.title")}</h2>
        <p className={s.muted}>{tx("x.familyProfile.categories.hint")}</p>
        <div className={s.checks}>
          {categories.map((c) => (
            <label key={c.id}>
              <input
                name="categoryIds"
                type="checkbox"
                value={c.id}
                defaultChecked={selected.includes(c.id)}
                onChange={() => setSuccess("")}
              />
              {categoryLabel(c, categories)}
            </label>
          ))}
        </div>
        <button className={s.button} disabled={busy}>
          {busy
            ? txb("x.familyProfile.common.saving")
            : txb("x.familyProfile.categories.save")}
        </button>
        {/* الرسالة بجانب زر الحفظ حتى تُرى بعد الضغط مباشرة. */}
        <div ref={feedback}>
          <Message error={error} success={success} />
        </div>
      </form>
    </section>
  );
}
/**
 * «مشاركة» أعلى لوحة الأسرة: رابط مختصر لصفحتها العامة بكل منتجاتها، بقائمة التطبيقات نفسها.
 * يظهر بعد اعتماد الأسرة فقط (قبلها لا صفحة عامة تُشارك).
 */
function FamilyShareTop({ name }: { name: string }) {
  const { txb } = useTx();
  const [share, setShare] = useState<{ url: string; slug: string } | null>(
    null,
  );
  useEffect(() => {
    let active = true;
    // القراءة نفسها تطلبها شارة الحالة: تُرسل مرة واحدة.
    warmApi("/api/producer/status");
    api<{ slug: string | null }>("/api/producer/status")
      .then(async (d) => {
        if (!d.slug) return;
        const r = await api<{ url: string }>(
          `/api/share?family=${encodeURIComponent(d.slug)}`,
        );
        if (active) setShare({ url: r.url, slug: d.slug });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  if (!share) return null;
  return (
    <div className={s.familyShareTop}>
      <Link href={`/producers/${share.slug}`}>
        {txb("x.familyProfile.dashboard.myPageLink")}
      </Link>
      <ShareButton
        title={name}
        url={share.url}
        text={txb("share.familyOwnText", { name })}
      />
    </div>
  );
}
/** أقسام لوحة الأسرة المنتجة: مربعات صغيرة بدل أسطر الروابط. */
export function Dashboard() {
  const session = useSession();
  const { txb } = useTx();
  // بطاقات لوحة الأسرة تظهر بعد وصول الملف: قراءاتها تبدأ معه لا بعده.
  const family = Boolean(session.user && isFamilyAccount(session.user));
  useEffect(() => {
    if (family)
      warmApi(
        "/api/producer/status",
        "/api/producer/availability",
        "/api/producer/fulfillment",
        "/api/producer/contact",
        "/api/producer/brand",
      );
  }, [family]);
  return (
    <AccountShell>
      <Guard {...session} />
      {session.ready && session.user && (
        <>
          {isFamilyAccount(session.user) && (
            <FamilyShareTop
              name={session.user.familyName || session.user.name}
            />
          )}
          <div className={s.actions}>
            <button
              className={s.button}
              onClick={async () => {
                try {
                  await stopPushOnLogout();
                  await api("/api/logout", { method: "POST" });
                  window.location.assign("/");
                } catch {
                  window.alert(txb("x.familyProfile.dashboard.logoutError"));
                }
              }}
            >
              {txb("x.familyProfile.dashboard.logout")}
            </button>
          </div>
          {isFamilyAccount(session.user) && (
            <p className={s.muted}>
              {txb("x.familyProfile.dashboard.couriersBefore")}{" "}
              <Link href="/couriers">
                {txb("x.familyProfile.dashboard.couriersLink")}
              </Link>
              {txb("x.familyProfile.dashboard.couriersAfter")}
            </p>
          )}
          {isFamilyAccount(session.user) && (
            <Link
              className={s.buttonSecondary}
              href="/dashboard/identity#table"
            >
              {txb("ftable.pick.jump")}
            </Link>
          )}
          {isFamilyAccount(session.user) && <FamilyInsightsCard />}
          {isFamilyAccount(session.user) && <CertificateCard />}
          <ProfileForm part="home" />
          <DeleteAccountSection />
        </>
      )}
    </AccountShell>
  );
}
