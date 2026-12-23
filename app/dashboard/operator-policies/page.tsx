"use client";

import { useEffect, useMemo, useState } from "react";
import { registeredOwnerName, signatoryMatches } from "@/lib/policies/signatory";
import {
  Archive,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  PencilLine,
  Send,
  X,
} from "lucide-react";
import { RichPolicyEditor } from "@/components/policies/rich-policy-editor";

type Policy = {
  id: string;
  title: string;
  version: number;
  content: string;
  contentFormat?: "plain_text" | "rich_text";
  status: "draft" | "published" | "archived";
  operatorId?: number | null;
  ownerType: "platform" | "operator";
};

type Operator = {
  id: string | number;
  companyName?: string;
  tradingName?: string;
  email?: string;
  isActive?: boolean;
};
type PolicyTemplate = {
  id: string;
  name: string;
  scenario: string;
  titleTemplate: string;
  contentTemplate: string;
  version: number;
};
type PolicyDraft = {
  id: string;
  title: string;
  content?: string;
  operatorId: number;
  status: string;
  revision: number;
};
type DraftAccess = {
  id: string;
  accessScope: "restricted" | "operator_organisation";
  permission: "view" | "edit";
  acceptedAt?: string | null;
  revokedAt?: string | null;
  expiresAt?: string | null;
};
type DraftApproval = {
  id: string;
  revision: number;
  contentHash: string;
  signatoryName: string;
  signatoryRole: string;
  createdAt: string;
};

type PolicyWorkspaceTab = "create" | "templates" | "drafts" | "published";

const MARKETPLACE_TEMPLATE = `UfitGo Marketplace Disclaimer

1. UfitGo's role
UfitGo provides a marketplace and payment-facilitation platform. The named operator sells and fulfils each package.

2. Operator policy and booking acceptance
Before payment, customers must review and accept the operator's cancellation and refund policy.

3. Support and escalation
Customers can contact UfitGo for marketplace support and escalation.`;

const TEMPLATE_SUMMARIES: Record<string, string> = {
  flexible_cancellation: "Flexible foundation with a clear refund timetable.",
  strict_supplier_costs:
    "Strict foundation for committed supplier costs and limited refund windows.",
  promotional_final_sale:
    "Promotional and final-sale terms with required exceptions.",
  visa_flight_multi_supplier:
    "Travel foundation for visa, flight, hotel, and supplier outcomes.",
};

function defaultInviteExpiry() {
  return new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function operatorLegalName(operator?: Operator) {
  return operator?.companyName || operator?.tradingName || "";
}

function expandOperatorPlaceholders(value: string, operator?: Operator) {
  const legalName = operatorLegalName(operator);
  return legalName ? value.replaceAll("[Operator legal name]", legalName) : value;
}

function unresolvedPolicyPlaceholders(draft?: Pick<PolicyDraft, "title" | "content"> | null) {
  return [...new Set(`${draft?.title || ""}\n${draft?.content || ""}`.match(/\[[^\]\n]+\]/g) || [])];
}

function activityActor(event: { actorType?: string; actorId?: string | null }) {
  if (event.actorType === "operator") return "Operator";
  if (event.actorType === "admin") return event.actorId?.replace(/^admin:/, "") || "UfitGo Admin";
  return "UfitGo system";
}

function activityLabel(event: { eventType: string; actorType?: string; actorId?: string | null; metadata?: { revision?: number; changeSummary?: string | null; notificationDelivered?: boolean; emailDelivered?: boolean } }) {
  if (event.eventType === "draft_updated") return `Edited by ${activityActor(event)}`;
  if (event.eventType === "draft_invitation_sent") {
    const channels = [event.metadata?.notificationDelivered && "in-app notification", event.metadata?.emailDelivered && "email"].filter(Boolean).join(" and ");
    return `Review invitation sent${channels ? ` by ${channels}` : ""}`;
  }
  if (event.eventType === "draft_invitation_delivery_failed") return "Review invitation delivery failed";
  if (event.eventType === "draft_expiry_reminder_sent") return "Expiry reminder sent";
  if (event.eventType === "draft_inactivity_reminder_sent") return "Inactivity reminder sent";
  if (event.eventType === "draft_expiry_reminder_delivery_failed" || event.eventType === "draft_inactivity_reminder_delivery_failed") return "Review reminder delivery failed";
  return event.eventType.replaceAll("_", " ");
}

function approvalStatusCopy(status: string) {
  if (status === "operator_approved") return { title: "Ready to publish", detail: "The current revision has valid operator approval.", className: "bg-[#eaf9f3] text-[#17201c]" };
  if (status === "approval_invalidated") return { title: "Approval invalidated", detail: "The policy changed after approval. Share the current revision for fresh operator review, or record a new out-of-band approval below.", className: "bg-[#fff7df] text-[#5f4100]" };
  if (status === "changes_requested") return { title: "Changes requested", detail: "Update the draft and send it back to the operator for review.", className: "bg-[#eef5fb] text-[#215b87]" };
  if (status === "admin_review") return { title: "Edited — needs fresh approval", detail: "An admin edited this draft, which invalidated any prior approval. Record a fresh approval (out-of-band) or share it for operator review before publishing.", className: "bg-[#eef5fb] text-[#215b87]" };
  if (status === "operator_review" || status === "shared") return { title: "Awaiting operator review", detail: "The operator must review and approve the current revision in their portal, or you can record an out-of-band approval below if they can't access it.", className: "bg-[#f4f7f5] text-[#35443e]" };
  return { title: "Approval required", detail: "Share the draft below for the operator to review and approve in their portal, or record an out-of-band approval if they can't access it.", className: "bg-[#f4f7f5] text-[#35443e]" };
}

function relativeActivityTime(value: string) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export default function OperatorPoliciesPage() {
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [drafts, setDrafts] = useState<PolicyDraft[]>([]);
  const [templates, setTemplates] = useState<PolicyTemplate[]>([]);
  const [operators, setOperators] = useState<Operator[]>([]);
  const [kind, setKind] = useState<"operator" | "platform">("operator");
  const [activeTab, setActiveTab] = useState<PolicyWorkspaceTab>("create");
  const [pendingCorrectionId, setPendingCorrectionId] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get("tab");
    if (["create", "templates", "drafts", "published"].includes(tab || "")) setActiveTab(tab as PolicyWorkspaceTab);
    const linkedOperatorId = params.get("operatorId");
    if (linkedOperatorId) {
      setKind("operator");
      setOperatorId(linkedOperatorId);
    }
    const linkedCorrection = params.get("correct");
    if (linkedCorrection) {
      setActiveTab("published");
      setPendingCorrectionId(linkedCorrection);
    }
  }, []);

  // Opens the correction editor for a policy linked from the package review screen.
  useEffect(() => {
    if (!pendingCorrectionId) return;
    const policy = policies.find((item) => item.id === pendingCorrectionId);
    if (!policy) return;
    setPendingCorrectionId(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("correct");
    window.history.replaceState(null, "", url);
    if (policy.status !== "published") {
      setMessage("That policy is no longer the published version. Open the latest version from the list to edit it.");
      return;
    }
    setCorrection({
      policy,
      title: policy.title,
      content: policy.content,
      contentFormat: policy.contentFormat || "plain_text",
      reason: "",
    });
  }, [pendingCorrectionId, policies]);

  const selectTab = (tab: PolicyWorkspaceTab) => {
    setActiveTab(tab);
    const url = new URL(window.location.href);
    if (tab === "create") url.searchParams.delete("tab");
    else url.searchParams.set("tab", tab);
    window.history.replaceState(null, "", url);
  };

  const [operatorId, setOperatorId] = useState("");
  const [operatorQuery, setOperatorQuery] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [editingTemplate, setEditingTemplate] = useState<PolicyTemplate | null>(null);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [editorDocumentKey, setEditorDocumentKey] = useState(0);
  const [form, setForm] = useState({ title: "", content: "", contentFormat: "plain_text" as "plain_text" | "rich_text" });
  const [editingDraft, setEditingDraft] = useState<{ id: string; revision: number } | null>(null);
  const [draftChangeSummary, setDraftChangeSummary] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    title: string;
    content: string;
    contentFormat: "plain_text" | "rich_text";
    ownerType: "operator" | "platform";
    operatorId?: number | null;
  } | null>(null);
  const [correction, setCorrection] = useState<{
    policy: Policy;
    title: string;
    content: string;
    contentFormat: "plain_text" | "rich_text";
    reason: string;
  } | null>(null);
  const [correcting, setCorrecting] = useState(false);
  const [publishingDraftId, setPublishingDraftId] = useState<string | null>(null);
  const [outOfBandApproval, setOutOfBandApproval] = useState<{
    draftId: string;
    draftTitle: string;
    expectedRevision: number;
    signatoryName: string;
    authorityConfirmed: boolean;
    legalAcknowledged: boolean;
    evidenceNote: string;
  } | null>(null);
  // The registered business owner the server will require as signatory, loaded when the dialog opens.
  const [approvalOwner, setApprovalOwner] = useState<{
    state: "loading" | "ready" | "missing" | "error";
    name: string;
  }>({ state: "loading", name: "" });
  const [ownerNameCopied, setOwnerNameCopied] = useState(false);
  const [recordingApproval, setRecordingApproval] = useState(false);
  const [sharing, setSharing] = useState<{
    mode: "share" | "activity";
    draft: PolicyDraft;
    accessScope: "restricted" | "operator_organisation";
    permission: "view" | "edit";
    expiresAt: string;
    access: DraftAccess[];
    activity: Array<{ id: string; eventType: string; actorType?: string; actorId?: string | null; createdAt: string; metadata?: { revision?: number; changeSummary?: string | null } }>;
    approvals: DraftApproval[];
    reviewUrl?: string;
  } | null>(null);

  const selectedOperator = operators.find(
    (operator) => String(operator.id) === operatorId,
  );
  const matchedOperators = useMemo(() => {
    const query = operatorQuery.trim().toLowerCase();
    return operators
      .filter(
        (operator) =>
          !query ||
          [operator.companyName, operator.tradingName, operator.email].some(
            (value) => value?.toLowerCase().includes(query),
          ),
      )
      .slice(0, 8);
  }, [operators, operatorQuery]);

  async function loadData() {
    setLoading(true);
    try {
      const [
        policyResponse,
        draftResponse,
        templateResponse,
        operatorResponse,
      ] = await Promise.all([
        fetch("/api/admin/operator-policies", { cache: "no-store" }),
        fetch("/api/admin/operator-policy-drafts", { cache: "no-store" }),
        fetch("/api/admin/operator-policy-templates", { cache: "no-store" }),
        fetch("/api/admin/operator-auth/operators?limit=100", {
          cache: "no-store",
        }),
      ]);
      const [policyPayload, draftPayload, templatePayload, operatorPayload] =
        await Promise.all([
          policyResponse.json(),
          draftResponse.json(),
          templateResponse.json(),
          operatorResponse.json(),
        ]);
      setPolicies(Array.isArray(policyPayload?.data) ? policyPayload.data : []);
      setDrafts(Array.isArray(draftPayload?.data) ? draftPayload.data : []);
      setTemplates(
        Array.isArray(templatePayload?.data) ? templatePayload.data : [],
      );
      const list = Array.isArray(operatorPayload?.data)
        ? operatorPayload.data
        : Array.isArray(operatorPayload)
          ? operatorPayload
          : [];
      setOperators(
        list.filter((operator: Operator) => operator.isActive !== false),
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  useEffect(() => {
    if (!message) return;
    const timeout = window.setTimeout(() => setMessage(null), 5000);
    return () => window.clearTimeout(timeout);
  }, [message]);

  function selectKind(nextKind: "operator" | "platform") {
    setKind(nextKind);
    setEditingDraft(null);
    setDraftChangeSummary("");
    setTemplateId("");
    setForm(
      nextKind === "platform"
        ? {
            title: "UfitGo Marketplace Disclaimer",
            content: MARKETPLACE_TEMPLATE,
            contentFormat: "plain_text",
          }
        : { title: "", content: "", contentFormat: "plain_text" },
    );
    setEditorDocumentKey((current) => current + 1);
  }

  function applyTemplate(template: PolicyTemplate) {
    setTemplateId(template.id);
    setForm({
      title: expandOperatorPlaceholders(template.titleTemplate, selectedOperator),
      content: expandOperatorPlaceholders(template.contentTemplate, selectedOperator),
      contentFormat: "plain_text",
    });
    setEditorDocumentKey((current) => current + 1);
  }

  function startBlankDraft() {
    setEditingDraft(null);
    setDraftChangeSummary("");
    setTemplateId("");
    setForm({ title: "", content: "", contentFormat: "plain_text" });
    setEditorDocumentKey((current) => current + 1);
  }

  async function saveTemplate(event: React.FormEvent) {
    event.preventDefault();
    if (!editingTemplate) return;
    setSavingTemplate(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/operator-policy-templates/${editingTemplate.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editingTemplate.name,
          titleTemplate: editingTemplate.titleTemplate,
          contentTemplate: editingTemplate.contentTemplate,
          expectedVersion: editingTemplate.version,
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.message || "Unable to update policy template");
      setEditingTemplate(null);
      setMessage("Policy template updated. New drafts will use the revised wording.");
      await loadData();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to update policy template");
    } finally {
      setSavingTemplate(false);
    }
  }

  function useAsTemplate(policy: Policy) {
    selectTab("create");
    setKind(policy.ownerType);
    setOperatorId(policy.operatorId ? String(policy.operatorId) : "");
    setTemplateId("");
    setForm({ title: policy.title, content: policy.content, contentFormat: policy.contentFormat || "plain_text" });
    setEditorDocumentKey((current) => current + 1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveDraft(event: React.FormEvent) {
    event.preventDefault();
    if (kind === "operator" && !operatorId) {
      setMessage("Choose the operator this policy belongs to.");
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const isOperator = kind === "operator";
      const response = await fetch(
        editingDraft
          ? `/api/admin/operator-policy-drafts/${editingDraft.id}`
          : isOperator
            ? "/api/admin/operator-policy-drafts"
          : "/api/admin/operator-policies",
        {
          method: editingDraft ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            editingDraft
              ? {
                  title: form.title,
                  content: form.content,
                  contentFormat: form.contentFormat,
                  expectedRevision: editingDraft.revision,
                  changeSummary: draftChangeSummary,
                }
              : isOperator
              ? {
                  operatorId: Number(operatorId),
                  title: form.title,
                  content: form.content,
                  contentFormat: form.contentFormat,
                  sourceTemplateId: templateId || undefined,
                }
              : {
                  title: form.title,
                  content: form.content,
                  contentFormat: form.contentFormat,
                  ownerType: "platform",
                  policyType: "ufitgo_marketplace_terms",
                },
          ),
        },
      );
      const payload = await response.json();
      if (!response.ok)
        throw new Error(payload?.message || "Unable to save policy");
      setMessage(
        editingDraft
          ? "Draft revision saved and recorded in the audit history."
          : isOperator
          ? "Operator policy draft saved. Sharing and operator approval are the next workflow phase."
          : "UfitGo disclaimer draft saved. Preview it before publishing.",
      );
      setTemplateId("");
      setEditingDraft(null);
      setDraftChangeSummary("");
      setForm(
        isOperator
          ? { title: "", content: "", contentFormat: "plain_text" }
          : { title: "", content: MARKETPLACE_TEMPLATE, contentFormat: "plain_text" },
      );
      await loadData();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to save policy",
      );
    } finally {
      setSaving(false);
    }
  }

  async function publishPolicy(id: string) {
    const response = await fetch(`/api/admin/operator-policies/${id}/publish`, {
      method: "PATCH",
    });
    if (response.ok) await loadData();
  }

  async function openDraftPanel(draft: PolicyDraft, mode: "share" | "activity") {
    setMessage(null);
    try {
      const response = await fetch(
        `/api/admin/operator-policy-drafts/${draft.id}`,
        { cache: "no-store" },
      );
      const payload = await response.json();
      if (!response.ok)
        throw new Error(payload?.message || "Unable to load draft details");
      setSharing({
        mode,
        draft: payload?.data?.draft || draft,
        accessScope: "restricted",
        permission: "edit",
        expiresAt: defaultInviteExpiry(),
        access: Array.isArray(payload?.data?.access) ? payload.data.access : [],
        activity: Array.isArray(payload?.data?.auditEvents) ? payload.data.auditEvents : [],
        approvals: Array.isArray(payload?.data?.approvals) ? payload.data.approvals : [],
      });
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to load draft details",
      );
    }
  }

  async function loadApprovalOwner(operatorId: number) {
    try {
      const response = await fetch(`/api/admin/operator-auth/operators/${operatorId}/dossier`, { cache: "no-store" });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error("Unable to load operator");
      const name = registeredOwnerName((payload?.data || payload)?.businessOwner);
      setApprovalOwner(name ? { state: "ready", name } : { state: "missing", name: "" });
    } catch {
      setApprovalOwner({ state: "error", name: "" });
    }
  }

  async function copyOwnerName() {
    if (!approvalOwner.name) return;
    try {
      await navigator.clipboard.writeText(approvalOwner.name);
      setOwnerNameCopied(true);
      window.setTimeout(() => setOwnerNameCopied(false), 2000);
    } catch {
      setMessage("Could not copy automatically. Select the name and copy it manually.");
    }
  }

  function openApprovalModal(draft: PolicyDraft) {
    setMessage(null);
    setApprovalOwner({ state: "loading", name: "" });
    setOwnerNameCopied(false);
    void loadApprovalOwner(draft.operatorId);
    setOutOfBandApproval({
      draftId: draft.id,
      draftTitle: draft.title,
      expectedRevision: draft.revision,
      signatoryName: "",
      authorityConfirmed: false,
      legalAcknowledged: false,
      evidenceNote: "",
    });
  }

  async function editDraft(draft: PolicyDraft) {
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/operator-policy-drafts/${draft.id}`, { cache: "no-store" });
      const payload = await response.json();
      const current = payload?.data?.draft;
      if (!response.ok || !current) throw new Error(payload?.message || "Unable to load policy draft");
      setKind("operator");
      setOperatorId(String(current.operatorId));
      setOperatorQuery("");
      setTemplateId(current.sourceTemplateId || "");
      setForm({ title: current.title, content: current.content, contentFormat: current.contentFormat || "plain_text" });
      setEditingDraft({ id: current.id, revision: current.revision });
      setDraftChangeSummary("");
      setEditorDocumentKey((key) => key + 1);
      selectTab("create");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to load policy draft");
    }
  }

  async function shareDraft() {
    if (!sharing) return;
    setMessage(null);
    try {
      const response = await fetch(
        `/api/admin/operator-policy-drafts/${sharing.draft.id}/share`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            accessScope: sharing.accessScope,
            permission: sharing.permission,
            expiresAt: sharing.expiresAt
              ? new Date(`${sharing.expiresAt}T23:59:59`).toISOString()
              : null,
          }),
        },
      );
      const payload = await response.json();
      if (!response.ok)
        throw new Error(payload?.message || "Unable to share draft");
      setSharing((current) => current ? { ...current, reviewUrl: payload?.data?.reviewUrl } : current);
      setMessage(
        `Draft shared for ${sharing.permission === "edit" ? "editing" : "viewing"}. The operator received a secure portal notification and email.`,
      );
      await loadData();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to share draft",
      );
    }
  }

  async function copyReviewLink() {
    if (!sharing?.reviewUrl || sharing.accessScope !== "restricted") return;
    try {
      await navigator.clipboard.writeText(sharing.reviewUrl);
      setMessage("Secure review link copied. It still requires the invited operator to sign in.");
    } catch {
      setMessage("Unable to copy the secure review link.");
    }
  }

  async function copyDraftPreviewLink(draft: PolicyDraft) {
    const websiteUrl = (process.env.NEXT_PUBLIC_WEBSITE_URL || "https://www.ufitgo.ng").replace(/\/$/, "");
    const previewUrl = `${websiteUrl}/policies/operator-drafts/${draft.id}`;
    try {
      await navigator.clipboard.writeText(previewUrl);
      setMessage("Read-only preview link copied. Anyone with the link can read this draft's current wording — it does not grant approval and requires no sign-in. Share it over WhatsApp, email, etc. for the operator's review.");
    } catch {
      setMessage("Unable to copy the preview link.");
    }
  }

  async function revokeDraftAccess(accessId: string) {
    if (!sharing) return;
    const response = await fetch(
      `/api/admin/operator-policy-drafts/${sharing.draft.id}/access/${accessId}/revoke`,
      { method: "PATCH" },
    );
    if (!response.ok) {
      setMessage("Unable to revoke access");
      return;
    }
    await openDraftPanel(sharing.draft, "share");
    setMessage("Operator access revoked.");
  }

  async function requestChanges(draft: PolicyDraft) {
    if (!window.confirm("Request changes from the operator for this draft?")) return;
    const response = await fetch(`/api/admin/operator-policy-drafts/${draft.id}/request-changes`, { method: "POST" });
    if (!response.ok) {
      setMessage("Unable to request policy changes.");
      return;
    }
    setMessage("Changes requested from the operator.");
    await loadData();
  }

  async function publishDraft(draft: PolicyDraft) {
    if (unresolvedPolicyPlaceholders(draft).length) {
      setMessage("Resolve all required policy placeholders before publication.");
      return;
    }
    if (!window.confirm("Publish this approved policy? Published wording will become immutable.")) return;
    setPublishingDraftId(draft.id);
    try {
      const response = await fetch(`/api/admin/operator-policy-drafts/${draft.id}/publish`, { method: "POST" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.message || "Unable to publish approved policy");
      setMessage("Approved operator policy published as an immutable version.");
      await loadData();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to publish approved policy");
    } finally {
      setPublishingDraftId(null);
    }
  }

  async function recordOutOfBandApproval() {
    if (!outOfBandApproval) return;
    if (!outOfBandApproval.signatoryName.trim()) {
      setMessage("Enter the registered business owner's exact legal name.");
      return;
    }
    if (approvalOwner.state === "ready" && !signatoryMatches(outOfBandApproval.signatoryName, approvalOwner.name)) {
      setMessage(`The signatory must be the registered business owner: ${approvalOwner.name}.`);
      return;
    }
    if (!outOfBandApproval.authorityConfirmed || !outOfBandApproval.legalAcknowledged) {
      setMessage("Both acknowledgements are required to record this approval.");
      return;
    }
    if (outOfBandApproval.evidenceNote.trim().length < 20) {
      setMessage("Describe how and where the operator confirmed approval (at least 20 characters).");
      return;
    }
    if (!window.confirm("Record this approval on the operator's behalf? This should only be used when the registered business owner confirmed approval through another channel (e.g. WhatsApp, email, phone).")) return;
    setRecordingApproval(true);
    try {
      const response = await fetch(`/api/admin/operator-policy-drafts/${outOfBandApproval.draftId}/approve-out-of-band`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expectedRevision: outOfBandApproval.expectedRevision,
          signatoryName: outOfBandApproval.signatoryName.trim(),
          authorityConfirmed: outOfBandApproval.authorityConfirmed,
          legalAcknowledged: outOfBandApproval.legalAcknowledged,
          evidenceNote: outOfBandApproval.evidenceNote.trim(),
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.message || "Unable to record out-of-band approval");
      setOutOfBandApproval(null);
      setMessage("Out-of-band approval recorded. The policy is ready to publish.");
      await loadData();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to record out-of-band approval");
    } finally {
      setRecordingApproval(false);
    }
  }

  async function archivePolicy(policy: Policy) {
    if (
      !window.confirm(
        `Archive ${policy.title} v${policy.version}? Existing booking evidence will remain unchanged.`,
      )
    )
      return;
    const response = await fetch(
      `/api/admin/operator-policies/${policy.id}/archive`,
      { method: "PATCH" },
    );
    if (!response.ok) setMessage("Unable to archive policy");
    else {
      setMessage("Policy archived.");
      await loadData();
    }
  }

  async function submitCorrection(event: React.FormEvent) {
    event.preventDefault();
    if (!correction) return;
    setCorrecting(true);
    try {
      const response = await fetch(
        `/api/admin/operator-policies/${correction.policy.id}/correct`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: correction.title,
            content: correction.content,
            contentFormat: correction.contentFormat,
            correctionReason: correction.reason,
          }),
        },
      );
      const payload = await response.json();
      if (!response.ok)
        throw new Error(payload?.message || "Unable to publish correction");
      setCorrection(null);
      setMessage(
        `Correction published. ${payload?.data?.reassignedPackageCount || 0} package assignment(s) moved to the new version.`,
      );
      await loadData();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to publish correction",
      );
    } finally {
      setCorrecting(false);
    }
  }

  return (
    <main className="space-y-7 p-4 sm:p-8">
      <header className="max-w-5xl">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#07845f]">
          Administration
        </p>
        <h1 className="mt-2 font-brand text-3xl font-bold text-[#17201c]">
          Operator policies
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[#68716d]">
          Create marketplace disclaimers and mobile-friendly operator policy
          drafts. Operator drafts will be shared for review and approval before
          Admin publication.
        </p>
      </header>

      {message && <div role="status" aria-live="polite" className="fixed right-4 top-4 z-50 flex max-w-md items-start gap-3 bg-[#0d7d5f] px-5 py-4 text-base font-semibold leading-6 text-white shadow-xl sm:right-6 sm:top-6"><CheckCircle2 className="mt-0.5 size-5 shrink-0" /><span>{message}</span><button type="button" onClick={() => setMessage(null)} aria-label="Dismiss notification" className="-mr-2 -mt-1 grid size-8 shrink-0 place-items-center text-white/85 hover:text-white"><X className="size-5" /></button></div>}

      <nav className="flex max-w-5xl gap-1 overflow-x-auto border-b border-[#dbe2de]" aria-label="Policy workspace">
        {([
          ["create", "Create policy"],
          ["templates", "Templates"],
          ["drafts", "Drafts and review"],
          ["published", "Published policies"],
        ] as const).map(([tab, label]) => (
          <button
            key={tab}
            type="button"
            onClick={() => selectTab(tab)}
            className={`shrink-0 border-b-2 px-4 py-3 text-sm font-bold ${activeTab === tab ? "border-[#0d7d5f] text-[#0d7d5f]" : "border-transparent text-[#52605a] hover:text-[#17201c]"}`}
          >
            {label}
          </button>
        ))}
      </nav>

      {activeTab === "create" && <section className="max-w-5xl bg-white px-0 py-1 sm:px-0">
        <div>
          <h2 className="font-brand text-xl font-bold text-[#17201c]">Create a policy</h2>
          <p className="mt-1 text-sm text-[#68716d]">Choose the policy owner, then use a starting point or author from scratch.</p>
          {editingDraft && <p className="mt-3 bg-[#eaf9f3] px-3 py-2 text-sm text-[#17201c]">Editing draft revision {editingDraft.revision}. Saving creates a new auditable revision.</p>}
        </div>
        <div
          className="mt-5 inline-flex rounded-lg bg-[#edf3f0] p-1"
          role="group"
          aria-label="Policy type"
        >
          <button
            type="button"
            onClick={() => selectKind("operator")}
            className={`min-h-10 rounded-md px-4 text-sm font-bold transition-colors ${kind === "operator" ? "bg-white text-[#0d7d5f] shadow-sm" : "text-[#52605a] hover:text-[#17201c]"}`}
          >
            Operator policy
          </button>
          <button
            type="button"
            onClick={() => selectKind("platform")}
            className={`min-h-10 rounded-md px-4 text-sm font-bold transition-colors ${kind === "platform" ? "bg-white text-[#0d7d5f] shadow-sm" : "text-[#52605a] hover:text-[#17201c]"}`}
          >
            UfitGo disclaimer
          </button>
        </div>

        <form onSubmit={saveDraft} className="mt-6 grid max-w-4xl gap-7">
          {kind === "operator" && (
            <div className="grid gap-3">
              <label className="text-sm font-bold text-[#35443e]">
                Choose operator
                <input
                  value={operatorQuery}
                  onChange={(event) => setOperatorQuery(event.target.value)}
                  placeholder="Search company, trading name, or email"
                  className="mt-1.5 h-11 w-full border border-[#d3dad7] bg-[#f8faf9] px-3 font-normal outline-none focus:border-[#0d7d5f]"
                />
              </label>
              {operatorQuery && (
                <div className="max-h-52 overflow-y-auto border border-[#dbe2de] bg-white">
                  {matchedOperators.map((operator) => (
                    <button
                      key={operator.id}
                      type="button"
                      onClick={() => {
                        setOperatorId(String(operator.id));
                        setOperatorQuery("");
                        setForm((current) => ({
                          ...current,
                          title: expandOperatorPlaceholders(current.title, operator),
                          content: expandOperatorPlaceholders(current.content, operator),
                        }));
                        setEditorDocumentKey((current) => current + 1);
                      }}
                      className="block w-full border-b border-[#eef2f0] px-3 py-3 text-left text-sm hover:bg-[#eaf9f3]"
                    >
                      <span className="block font-bold text-[#17201c]">
                        {operator.companyName ||
                          operator.tradingName ||
                          `Operator ${operator.id}`}
                      </span>
                      <span className="text-xs text-[#68716d]">
                        {operator.email || `ID ${operator.id}`}
                      </span>
                    </button>
                  ))}
                  {!matchedOperators.length && (
                    <p className="p-3 text-sm text-[#68716d]">
                      No active operator found.
                    </p>
                  )}
                </div>
              )}
              {selectedOperator && (
                <p className="bg-[#eaf9f3] px-3 py-2.5 text-sm text-[#17201c]">
                  Draft for{" "}
                  <strong>
                    {selectedOperator.companyName ||
                      selectedOperator.tradingName ||
                      `Operator ${selectedOperator.id}`}
                  </strong>{" "}
                  <button
                    type="button"
                    onClick={() => setOperatorId("")}
                    className="ml-2 underline"
                  >
                    Change
                  </button>
                </p>
              )}
            </div>
          )}

          {kind === "operator" && (
            <fieldset>
              <legend className="text-sm font-bold text-[#35443e]">
                Start from template
              </legend>
              <p className="mt-1 text-sm text-[#68716d]">
                Choose the closest scenario. The policy remains editable before
                review.
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <button
                  type="button"
                  onClick={startBlankDraft}
                  className={`min-h-28 rounded-lg p-4 text-left transition-colors ${!templateId ? "bg-[#eaf9f3] ring-1 ring-inset ring-[#0d7d5f]" : "bg-[#f4f7f5] hover:bg-[#edf3f0]"}`}
                >
                  <p className="font-bold text-[#17201c]">Blank draft</p>
                  <p className="mt-2 text-xs leading-5 text-[#68716d]">
                    Start with an empty policy and write the wording yourself.
                  </p>
                </button>
                {templates.map((template) => (
                  <button
                    key={template.id}
                    type="button"
                    onClick={() => applyTemplate(template)}
                    className={`min-h-28 rounded-lg p-4 text-left transition-colors ${templateId === template.id ? "bg-[#eaf9f3] ring-1 ring-inset ring-[#0d7d5f]" : "bg-[#f4f7f5] hover:bg-[#edf3f0]"}`}
                  >
                    <p className="font-bold text-[#17201c]">{template.name}</p>
                    <p className="mt-2 text-xs leading-5 text-[#68716d]">
                      {TEMPLATE_SUMMARIES[template.scenario]}
                    </p>
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          <label className="text-sm font-bold text-[#35443e]">
            Policy title
            <input
              required
              value={form.title}
              onChange={(event) =>
                setForm({ ...form, title: event.target.value })
              }
              placeholder={
                kind === "operator"
                  ? "2027 Hajj Cancellation & Refund Policy"
                  : "UfitGo Marketplace Disclaimer"
              }
              className="mt-1.5 h-11 w-full border border-[#d3dad7] bg-[#f8faf9] px-3 font-normal outline-none focus:border-[#0d7d5f]"
            />
          </label>
          <div className="text-sm font-bold text-[#35443e]">
            Policy text
            <RichPolicyEditor
              key={editorDocumentKey}
              value={form.content}
              contentFormat={form.contentFormat}
              onChange={(content) => setForm((current) => ({ ...current, content, contentFormat: "rich_text" }))}
            />
          </div>
          {editingDraft && <label className="text-sm font-bold text-[#35443e]">What changed?<input required value={draftChangeSummary} onChange={(event) => setDraftChangeSummary(event.target.value)} placeholder="For example: clarified supplier cancellation fees" className="mt-1.5 h-11 w-full border border-[#d3dad7] bg-[#f8faf9] px-3 font-normal outline-none focus:border-[#0d7d5f]" /></label>}
          <div className="sticky bottom-0 -mx-4 flex flex-wrap gap-3 border-t border-[#dbe2de] bg-white p-4 sm:mx-0 sm:justify-end sm:border-0 sm:px-0">
            <button
              type="button"
              onClick={() =>
                setPreview({
                  title: form.title || "Untitled policy",
                  content: form.content,
                  contentFormat: form.contentFormat,
                  ownerType: kind,
                  operatorId: operatorId ? Number(operatorId) : null,
                })
              }
              className="inline-flex h-11 items-center gap-2 border border-[#0d7d5f] px-4 text-sm font-bold text-[#0d7d5f]"
            >
              <Eye className="size-4" />
              Preview
            </button>
            <button
              disabled={saving}
              className="inline-flex h-11 items-center gap-2 bg-[#0d7d5f] px-4 text-sm font-bold text-white disabled:opacity-50"
            >
              <FileText className="size-4" />
              {saving ? "Saving..." : editingDraft ? "Save revision" : "Save draft"}
            </button>
          </div>
        </form>
      </section>}

      {activeTab === "templates" && <section className="border border-[#dbe2de] bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-brand text-lg font-bold text-[#17201c]">Manage policy templates</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-[#68716d]">Edit the reusable starting wording here. Existing drafts and published policies are not changed.</p>
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {templates.map((template) => <button key={template.id} type="button" onClick={() => setEditingTemplate({ ...template })} className="border border-[#dbe2de] bg-[#f8faf9] p-4 text-left hover:border-[#0d7d5f]"><p className="font-bold text-[#17201c]">{template.name}</p><p className="mt-1 text-xs text-[#68716d]">Version {template.version} · Edit reusable wording</p></button>)}
        </div>
      </section>}

      {activeTab === "drafts" && <section className="border border-[#dbe2de] bg-white p-4 shadow-sm sm:p-6">
        <h2 className="font-brand text-lg font-bold text-[#17201c]">
          Operator policy drafts
        </h2>
        <p className="mt-1 text-sm text-[#68716d]">
          Share a protected portal review with the selected operator. The invite
          is tied to their signed-in account, not a public link.
        </p>
        <div className="mt-4 space-y-2">
          {loading ? (
            <p className="text-sm text-[#68716d]">Loading drafts...</p>
          ) : !drafts.length ? (
            <p className="text-sm text-[#68716d]">
              No operator policy drafts yet.
            </p>
          ) : (
            drafts.map((draft) => (
              <article
                key={draft.id}
                className="flex flex-wrap items-center justify-between gap-3 border border-[#dbe2de] bg-[#f8faf9] p-3"
              >
                <div>
                  <p className="font-bold text-[#17201c]">{draft.title}</p>
                  <p className="mt-1 text-xs text-[#68716d]">
                    Operator {draft.operatorId} · Revision {draft.revision}
                  </p>
                  <span className={`mt-1.5 inline-block px-2 py-0.5 text-xs font-bold ${approvalStatusCopy(draft.status).className}`}>{approvalStatusCopy(draft.status).title}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => void editDraft(draft)} className="inline-flex h-10 items-center gap-2 border border-[#d3dad7] px-3 text-sm font-bold text-[#35443e]"><FileText className="size-4" />Edit draft</button>
                  {draft.status === "operator_approved" && <button type="button" disabled={publishingDraftId === draft.id} onClick={() => void publishDraft(draft)} className="inline-flex h-10 items-center gap-2 bg-[#0d7d5f] px-3 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50"><CheckCircle2 className="size-4" />{publishingDraftId === draft.id ? "Publishing..." : "Publish"}</button>}
                  {["draft", "shared", "operator_review", "approval_invalidated", "admin_review"].includes(draft.status) && <button type="button" onClick={() => openApprovalModal(draft)} className="inline-flex h-10 items-center gap-2 bg-[#0d7d5f] px-3 text-sm font-bold text-white hover:bg-[#0b6b51]"><CheckCircle2 className="size-4" />Record approval</button>}
                  <button type="button" onClick={() => void openDraftPanel(draft, "share")} className="inline-flex h-10 items-center gap-2 border border-[#0d7d5f] px-3 text-sm font-bold text-[#0d7d5f]"><Send className="size-4" />Share</button>
                  {["draft", "shared", "operator_review", "approval_invalidated"].includes(draft.status) && <button type="button" onClick={() => void requestChanges(draft)} className="inline-flex h-10 items-center px-2 text-sm font-bold text-[#215b87] underline">Request changes</button>}
                  <button type="button" onClick={() => void copyDraftPreviewLink(draft)} aria-label="Copy read-only preview link" title="Copy read-only preview link (no sign-in required)" className="inline-flex size-10 items-center justify-center border border-[#d3dad7] text-[#52605a] hover:border-[#0d7d5f] hover:text-[#0d7d5f]"><Copy className="size-4" /></button>
                  <button type="button" onClick={() => void openDraftPanel(draft, "activity")} aria-label="View activity" title="View activity" className="inline-flex size-10 items-center justify-center border border-[#d3dad7] text-[#52605a] hover:border-[#0d7d5f] hover:text-[#0d7d5f]"><Clock className="size-4" /></button>
                </div>
              </article>
            ))
          )}
        </div>
      </section>}

      {activeTab === "published" && <section className="border border-[#dbe2de] bg-white p-4 shadow-sm sm:p-6">
        <h2 className="font-brand text-lg font-bold text-[#17201c]">
          Policy versions
        </h2>
        <p className="mt-1 text-sm leading-6 text-[#68716d]">
          Published wording is permanent. Use an existing version as a starting
          point, or correct a material error without changing booking evidence.
        </p>
        <div className="mt-5 space-y-3">
          {loading ? (
            <p className="text-sm text-[#68716d]">Loading policies...</p>
          ) : (
            policies.map((policy) => (
              <article
                key={policy.id}
                className="flex flex-wrap items-center justify-between gap-3 border border-[#dbe2de] bg-[#f8faf9] p-4"
              >
                <div>
                  <p className="font-bold text-[#17201c]">
                    {policy.title}{" "}
                    <span className="text-sm text-[#68716d]">
                      v{policy.version}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-[#68716d]">
                    {policy.ownerType === "platform"
                      ? "UfitGo marketplace disclaimer"
                      : `Operator ${policy.operatorId}`}{" "}
                    · {policy.status}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setPreview({
                        title: policy.title,
                        content: policy.content,
                        contentFormat: policy.contentFormat || "plain_text",
                        ownerType: policy.ownerType,
                        operatorId: policy.operatorId,
                      })
                    }
                    className="inline-flex h-9 items-center gap-2 border border-[#d3dad7] px-3 text-sm font-bold text-[#52605a]"
                  >
                    <Eye className="size-4" />
                    Preview
                  </button>
                  {policy.status === "published" && (
                    <a
                      href={`${(process.env.NEXT_PUBLIC_WEBSITE_URL || "https://www.ufitgo.ng").replace(/\/$/, "")}${policy.ownerType === "platform" ? "/policies/marketplace" : `/policies/operators/${policy.id}`}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-9 items-center gap-2 border border-[#d3dad7] px-3 text-sm font-bold text-[#52605a]"
                    >
                      <ExternalLink className="size-4" />
                      View public page
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => useAsTemplate(policy)}
                    className="inline-flex h-9 items-center gap-2 border border-[#d3dad7] px-3 text-sm font-bold text-[#52605a]"
                  >
                    <FileText className="size-4" />
                    Use as template
                  </button>
                  {policy.status === "draft" ? (
                    <button
                      type="button"
                      onClick={() => void publishPolicy(policy.id)}
                      className="inline-flex h-9 items-center gap-2 border border-[#0d7d5f] px-3 text-sm font-bold text-[#0d7d5f]"
                    >
                      <Send className="size-4" />
                      Publish
                    </button>
                  ) : policy.status === "published" ? (
                    <>
                      <span className="inline-flex items-center gap-1 text-sm font-bold text-[#0d7d5f]">
                        <CheckCircle2 className="size-4" />
                        Published
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setCorrection({
                            policy,
                            title: policy.title,
                            content: policy.content,
                            contentFormat: policy.contentFormat || "plain_text",
                            reason: "",
                          })
                        }
                        className="inline-flex h-9 items-center gap-2 border border-[#2c6e9e] px-3 text-sm font-bold text-[#215b87]"
                      >
                        <PencilLine className="size-4" />
                        Correct wording
                      </button>
                      <button
                        type="button"
                        onClick={() => void archivePolicy(policy)}
                        className="inline-flex h-9 items-center gap-2 border border-[#a74b4b] px-3 text-sm font-bold text-[#9f3434]"
                      >
                        <Archive className="size-4" />
                        Archive
                      </button>
                    </>
                  ) : null}
                </div>
              </article>
            ))
          )}
        </div>
      </section>}

      {preview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Policy preview"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#17201c]/45 p-3"
        >
          <section className="flex max-h-[90vh] w-full max-w-3xl flex-col bg-white shadow-2xl">
            <header className="flex items-start justify-between gap-4 border-b border-[#dbe2de] px-5 py-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#07845f]">
                  {preview.ownerType === "platform"
                    ? "UfitGo marketplace disclaimer"
                    : `Operator ${preview.operatorId || ""} policy`}
                </p>
                <h2 className="mt-1 font-brand text-xl font-bold text-[#17201c]">
                  {preview.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPreview(null)}
                aria-label="Close preview"
                className="grid size-11 place-items-center text-[#52605a]"
              >
                <X className="size-5" />
              </button>
            </header>
            <div className="overflow-y-auto px-5 py-5 text-sm leading-7 text-[#33413a]">
              {preview.contentFormat === "rich_text" ? <div dangerouslySetInnerHTML={{ __html: preview.content }} /> : <div className="whitespace-pre-wrap">{preview.content}</div>}
            </div>
          </section>
        </div>
      )}
      {editingTemplate && <div role="dialog" aria-modal="true" aria-label="Edit policy template" className="fixed inset-0 z-50 flex items-center justify-center bg-[#17201c]/45 p-3"><form onSubmit={saveTemplate} className="flex max-h-[90vh] w-full max-w-3xl flex-col bg-white shadow-2xl"><header className="flex items-start justify-between gap-4 border-b border-[#dbe2de] px-5 py-4"><div><p className="text-xs font-bold uppercase tracking-[0.12em] text-[#07845f]">Reusable template · Version {editingTemplate.version}</p><h2 className="mt-1 font-brand text-xl font-bold text-[#17201c]">Edit policy template</h2><p className="mt-2 text-sm leading-6 text-[#68716d]">Use the approved wording from the template reference. Keep placeholders in square brackets where operators must supply information.</p></div><button type="button" onClick={() => setEditingTemplate(null)} aria-label="Close template editor" className="grid size-11 place-items-center text-[#52605a]"><X className="size-5" /></button></header><div className="space-y-5 overflow-y-auto px-5 py-5"><label className="block text-sm font-bold text-[#35443e]">Template name<input required value={editingTemplate.name} onChange={(event) => setEditingTemplate({ ...editingTemplate, name: event.target.value })} className="mt-1.5 h-11 w-full border border-[#d3dad7] bg-[#f8faf9] px-3 font-normal outline-none focus:border-[#0d7d5f]" /></label><label className="block text-sm font-bold text-[#35443e]">Policy title template<input required value={editingTemplate.titleTemplate} onChange={(event) => setEditingTemplate({ ...editingTemplate, titleTemplate: event.target.value })} className="mt-1.5 h-11 w-full border border-[#d3dad7] bg-[#f8faf9] px-3 font-normal outline-none focus:border-[#0d7d5f]" /></label><label className="block text-sm font-bold text-[#35443e]">Policy content template<textarea required value={editingTemplate.contentTemplate} onChange={(event) => setEditingTemplate({ ...editingTemplate, contentTemplate: event.target.value })} className="mt-1.5 min-h-80 w-full border border-[#d3dad7] bg-[#f8faf9] p-3 font-mono text-sm font-normal leading-6 outline-none focus:border-[#0d7d5f]" /></label></div><footer className="flex justify-end gap-3 border-t border-[#dbe2de] px-5 py-4"><button type="button" onClick={() => setEditingTemplate(null)} className="h-11 px-4 text-sm font-bold text-[#52605a]">Cancel</button><button disabled={savingTemplate} className="h-11 bg-[#0d7d5f] px-4 text-sm font-bold text-white disabled:opacity-50">{savingTemplate ? "Saving..." : "Save new template version"}</button></footer></form></div>}
      {sharing?.mode === "share" && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share operator draft"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#17201c]/45 p-3"
        >
          <section className="w-full max-w-lg bg-white shadow-2xl">
            <header className="flex items-start justify-between gap-4 border-b border-[#dbe2de] px-5 py-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#07845f]">
                  Share with operator
                </p>
                <h2 className="mt-1 font-brand text-xl font-bold text-[#17201c]">
                  {sharing.draft.title}
                </h2>
                <p className="mt-2 text-sm leading-6 text-[#68716d]">
                  Lets the operator review and approve this themselves in their portal. Access always requires operator sign-in — the link alone never grants access.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSharing(null)}
                aria-label="Close sharing"
                className="grid size-11 place-items-center text-[#52605a]"
              >
                <X className="size-5" />
              </button>
            </header>
            <div className="space-y-5 px-5 py-5">
              <fieldset>
                <legend className="text-sm font-semibold text-[#52605a]">Access scope</legend>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setSharing({ ...sharing, accessScope: "restricted" })} className={`min-h-12 border px-3 text-sm font-bold ${sharing.accessScope === "restricted" ? "border-[#0d7d5f] bg-[#eaf9f3] text-[#0d7d5f]" : "border-[#d3dad7] text-[#52605a]"}`}>This operator account</button>
                  <button type="button" onClick={() => setSharing({ ...sharing, accessScope: "operator_organisation" })} className={`min-h-12 border px-3 text-sm font-bold ${sharing.accessScope === "operator_organisation" ? "border-[#0d7d5f] bg-[#eaf9f3] text-[#0d7d5f]" : "border-[#d3dad7] text-[#52605a]"}`}>Operator organisation</button>
                </div>
                <p className="mt-2 text-xs leading-5 text-[#68716d]">Organisation access will extend to verified organisation users as those accounts are introduced.</p>
              </fieldset>
              <fieldset>
                <legend className="text-sm font-semibold text-[#52605a]">
                  Permission
                </legend>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSharing({ ...sharing, permission: "edit" })
                    }
                    className={`min-h-12 border px-3 text-sm font-bold ${sharing.permission === "edit" ? "border-[#0d7d5f] bg-[#eaf9f3] text-[#0d7d5f]" : "border-[#d3dad7] text-[#52605a]"}`}
                  >
                    Can edit
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSharing({ ...sharing, permission: "view" })
                    }
                    className={`min-h-12 border px-3 text-sm font-bold ${sharing.permission === "view" ? "border-[#0d7d5f] bg-[#eaf9f3] text-[#0d7d5f]" : "border-[#d3dad7] text-[#52605a]"}`}
                  >
                    View only
                  </button>
                </div>
              </fieldset>
              <label className="block text-sm font-semibold text-[#52605a]">
                Expiry <span className="font-normal">(optional)</span>
                <input
                  type="date"
                  value={sharing.expiresAt}
                  onChange={(event) =>
                    setSharing({ ...sharing, expiresAt: event.target.value })
                  }
                  className="mt-1.5 h-11 w-full border border-[#d3dad7] bg-[#f8faf9] px-3 font-normal"
                />
              </label>
              <button
                type="button"
                onClick={() => void shareDraft()}
                className="inline-flex h-11 items-center gap-2 bg-[#0d7d5f] px-4 text-sm font-bold text-white"
              >
                <Send className="size-4" />
                Send secure invite
              </button>
              {sharing.accessScope === "restricted" && sharing.reviewUrl && <button type="button" onClick={() => void copyReviewLink()} className="ml-3 inline-flex h-11 items-center border border-[#0d7d5f] px-4 text-sm font-bold text-[#0d7d5f]">Copy review link</button>}
              <div className="border-t border-[#dbe2de] pt-4">
                <p className="text-sm font-semibold text-[#52605a]">
                  Current access
                </p>
                <div className="mt-2 space-y-2">
                  {sharing.access.length ? (
                    sharing.access.map((access) => (
                        <div
                          key={access.id}
                          className="flex items-center justify-between gap-3 bg-[#f8faf9] p-3 text-sm"
                        >
                          <span>
                            {access.accessScope === "operator_organisation" ? "Organisation" : "This operator account"} · {access.permission === "edit" ? "Can edit" : "View only"}
                            {access.revokedAt ? " · Revoked" : access.expiresAt && new Date(access.expiresAt) <= new Date() ? " · Expired" : access.acceptedAt ? ` · Accepted ${new Date(access.acceptedAt).toLocaleDateString()}` : " · Invited"}
                            {access.expiresAt
                              ? ` · expires ${new Date(access.expiresAt).toLocaleDateString()}`
                              : " · no expiry"}
                          </span>
                          {!access.revokedAt && !(access.expiresAt && new Date(access.expiresAt) <= new Date()) && <button type="button" onClick={() => void revokeDraftAccess(access.id)} className="font-bold text-[#9f3434] underline">Revoke</button>}
                        </div>
                      ))
                  ) : (
                    <p className="text-sm text-[#68716d]">
                      No active operator access.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </section>
        </div>
      )}
      {sharing?.mode === "activity" && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Draft activity"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#17201c]/45 p-3"
        >
          <section className="flex max-h-[90vh] w-full max-w-lg flex-col bg-white shadow-2xl">
            <header className="flex items-start justify-between gap-4 border-b border-[#dbe2de] px-5 py-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#07845f]">
                  Activity
                </p>
                <h2 className="mt-1 font-brand text-xl font-bold text-[#17201c]">
                  {sharing.draft.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSharing(null)}
                aria-label="Close activity"
                className="grid size-11 place-items-center text-[#52605a]"
              >
                <X className="size-5" />
              </button>
            </header>
            <div className="space-y-2 overflow-y-auto px-5 py-5">
              {sharing.activity.slice(0, 20).map((event) => <p key={event.id} className="bg-[#f8faf9] p-3 text-sm text-[#52605a]"><span className="font-semibold text-[#17201c]">{activityLabel(event)}</span>{event.metadata?.revision ? ` · Revision ${event.metadata.revision}` : ""}{event.metadata?.changeSummary ? ` · ${event.metadata.changeSummary}` : ""}<span className="block pt-1 text-xs text-[#68716d]">{relativeActivityTime(event.createdAt)}</span></p>)}
              {!sharing.activity.length && <p className="text-sm text-[#68716d]">No activity recorded yet.</p>}
            </div>
          </section>
        </div>
      )}
      {outOfBandApproval && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Record out-of-band approval"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#17201c]/45 p-3"
        >
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-y-auto bg-white shadow-2xl">
            <header className="flex items-start justify-between gap-4 border-b border-[#dbe2de] px-5 py-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#07845f]">{outOfBandApproval.draftTitle} · Revision {outOfBandApproval.expectedRevision}</p>
                <h2 className="mt-1 font-brand text-xl font-bold text-[#17201c]">Record approval (out-of-band)</h2>
                <p className="mt-2 text-sm leading-6 text-[#68716d]">Use this only when the registered business owner confirmed approval through another channel (WhatsApp, email, phone call) instead of the operator portal. This creates the same legal approval record the portal would, attributed to you.</p>
              </div>
              <button type="button" onClick={() => setOutOfBandApproval(null)} aria-label="Close" className="grid size-11 place-items-center text-[#52605a]"><X className="size-5" /></button>
            </header>
            <div className="space-y-4 px-5 py-5">
              <div className="border border-[#dbe2de] bg-[#f8faf9] p-3">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#68716d]">Registered business owner</p>
                {approvalOwner.state === "loading" && <p className="mt-1 text-sm text-[#68716d]">Loading the registered name…</p>}
                {approvalOwner.state === "ready" && (
                  <div className="mt-1 flex items-center justify-between gap-3">
                    <p className="select-all text-base font-bold text-[#17201c]">{approvalOwner.name}</p>
                    <div className="flex shrink-0 gap-2">
                      <button type="button" onClick={() => void copyOwnerName()} className="inline-flex h-9 items-center gap-1.5 border border-[#cbd5d0] bg-white px-3 text-xs font-bold text-[#32443d]">
                        <Copy className="size-3.5" /> {ownerNameCopied ? "Copied" : "Copy"}
                      </button>
                      <button type="button" onClick={() => setOutOfBandApproval({ ...outOfBandApproval, signatoryName: approvalOwner.name })} className="h-9 bg-[#e6f4ee] px-3 text-xs font-bold text-[#0d7d5f]">Use this name</button>
                    </div>
                  </div>
                )}
                {approvalOwner.state === "missing" && (
                  <p className="mt-1 text-sm font-semibold text-[#8a6116]">No business owner is on file for this operator. Add the owner's first and last name on the operator's profile before recording an approval.</p>
                )}
                {approvalOwner.state === "error" && (
                  <p className="mt-1 text-sm text-[#68716d]">Could not load the registered name. Copy it from the operator's profile instead.</p>
                )}
              </div>
              <label className="block text-sm font-bold text-[#35443e]">Signatory's legal name
                <input
                  value={outOfBandApproval.signatoryName}
                  onChange={(event) => setOutOfBandApproval({ ...outOfBandApproval, signatoryName: event.target.value })}
                  placeholder={approvalOwner.state === "ready" ? "Paste or type the registered name shown above" : "Must match the registered business owner's exact name"}
                  className="mt-1.5 h-11 w-full border border-[#d3dad7] bg-[#f8faf9] px-3 font-normal outline-none focus:border-[#0d7d5f]"
                />
                {approvalOwner.state === "ready" && outOfBandApproval.signatoryName.trim() && (
                  <span className={`mt-1.5 block text-xs font-semibold ${signatoryMatches(outOfBandApproval.signatoryName, approvalOwner.name) ? "text-[#0d7d5f]" : "text-[#b42318]"}`}>
                    {signatoryMatches(outOfBandApproval.signatoryName, approvalOwner.name) ? "Matches the registered owner." : "Does not match the registered owner yet."}
                  </span>
                )}
              </label>
              <label className="flex items-start gap-2 text-sm leading-6">
                <input
                  type="checkbox"
                  checked={outOfBandApproval.authorityConfirmed}
                  onChange={(event) => setOutOfBandApproval({ ...outOfBandApproval, authorityConfirmed: event.target.checked })}
                  className="mt-1"
                />
                <span>I confirmed this person has authority to approve policies on behalf of the operator.</span>
              </label>
              <label className="flex items-start gap-2 text-sm leading-6">
                <input
                  type="checkbox"
                  checked={outOfBandApproval.legalAcknowledged}
                  onChange={(event) => setOutOfBandApproval({ ...outOfBandApproval, legalAcknowledged: event.target.checked })}
                  className="mt-1"
                />
                <span>The signatory acknowledged the current policy wording and agreed to be legally bound by it.</span>
              </label>
              <label className="block text-sm font-bold text-[#35443e]">Evidence note
                <textarea
                  value={outOfBandApproval.evidenceNote}
                  maxLength={2000}
                  onChange={(event) => setOutOfBandApproval({ ...outOfBandApproval, evidenceNote: event.target.value })}
                  placeholder="Describe how and where the operator confirmed approval, e.g. WhatsApp message reference, call date/time and participants"
                  className="mt-1.5 min-h-28 w-full border border-[#d3dad7] bg-[#f8faf9] p-3 font-normal outline-none focus:border-[#0d7d5f]"
                />
              </label>
            </div>
            <footer className="flex justify-end gap-3 border-t border-[#dbe2de] px-5 py-4">
              <button type="button" onClick={() => setOutOfBandApproval(null)} className="h-11 px-4 text-sm font-bold text-[#52605a]">Cancel</button>
              <button type="button" disabled={recordingApproval || approvalOwner.state === "missing" || (approvalOwner.state === "ready" && !signatoryMatches(outOfBandApproval.signatoryName, approvalOwner.name))} onClick={() => void recordOutOfBandApproval()} className="h-11 bg-[#0d7d5f] px-4 text-sm font-bold text-white disabled:opacity-50">{recordingApproval ? "Recording..." : "Record approval"}</button>
            </footer>
          </div>
        </div>
      )}
      {correction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Correct published policy"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#17201c]/45 p-3"
        >
          <form
            onSubmit={submitCorrection}
            className="flex max-h-[90vh] w-full max-w-3xl flex-col bg-white shadow-2xl"
          >
            <header className="flex items-start justify-between gap-4 border-b border-[#dbe2de] px-5 py-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#215b87]">
                  Correcting {correction.policy.title} v
                  {correction.policy.version}
                </p>
                <h2 className="mt-1 font-brand text-xl font-bold text-[#17201c]">
                  Publish corrected policy
                </h2>
                <p className="mt-2 text-sm leading-6 text-[#68716d]">
                  The original remains in booking evidence, is archived, and
                  package assignments move to this replacement.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCorrection(null)}
                aria-label="Close correction"
                className="grid size-11 place-items-center text-[#52605a]"
              >
                <X className="size-5" />
              </button>
            </header>
            <div className="grid gap-4 overflow-y-auto px-5 py-5">
              <label className="text-sm font-semibold text-[#52605a]">
                Correction reason
                <textarea
                  required
                  rows={3}
                  value={correction.reason}
                  onChange={(event) =>
                    setCorrection({ ...correction, reason: event.target.value })
                  }
                  className="mt-1.5 w-full border border-[#d3dad7] bg-[#f8faf9] px-3 py-2 font-normal outline-none focus:border-[#0d7d5f]"
                />
              </label>
              <label className="text-sm font-semibold text-[#52605a]">
                Policy title
                <input
                  required
                  value={correction.title}
                  onChange={(event) =>
                    setCorrection({ ...correction, title: event.target.value })
                  }
                  className="mt-1.5 h-11 w-full border border-[#d3dad7] bg-[#f8faf9] px-3 font-normal outline-none focus:border-[#0d7d5f]"
                />
              </label>
              <div className="text-sm font-semibold text-[#52605a]">
                Corrected policy text
                <RichPolicyEditor
                  value={correction.content}
                  contentFormat={correction.contentFormat}
                  onChange={(content) => setCorrection({ ...correction, content, contentFormat: "rich_text" })}
                />
              </div>
            </div>
            <footer className="flex flex-wrap justify-end gap-3 border-t border-[#dbe2de] px-5 py-4">
              <button
                type="button"
                onClick={() => setCorrection(null)}
                className="h-11 border border-[#d3dad7] px-4 text-sm font-bold text-[#52605a]"
              >
                Cancel
              </button>
              <button
                disabled={correcting}
                className="inline-flex h-11 items-center gap-2 bg-[#215b87] px-4 text-sm font-bold text-white disabled:opacity-50"
              >
                <PencilLine className="size-4" />
                {correcting ? "Publishing..." : "Publish correction"}
              </button>
            </footer>
          </form>
        </div>
      )}
    </main>
  );
}
