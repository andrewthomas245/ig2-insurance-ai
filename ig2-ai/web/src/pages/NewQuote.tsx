import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api/client";
import type { CreateQuoteInput, Gender, PaymentFrequency, QuoteDetail } from "../api/types";
import { errorMessage } from "../lib/format";

const MAX_BENEFICIARIES = 3;
const RELATIONSHIPS = [
  "Spouse",
  "Child",
  "Parent",
  "Grandparent",
  "Sibling",
  "Cousin",
  "Pibling",
  "Nibling",
  "Friend"
] as const;

interface BeneficiaryForm {
  name: string;
  gender: Gender;
  nrc: string;
  relationship: string;
  phone: string;
  address: string;
}

const EMPTY_BENEFICIARY: BeneficiaryForm = {
  name: "",
  gender: "FEMALE",
  nrc: "",
  relationship: "",
  phone: "",
  address: ""
};

interface FormState {
  insuredName: string;
  gender: Gender;
  fatherName: string;
  dateOfBirth: string;
  nrc: string;
  occupation: string;
  contactPhone: string;
  residenceNo: string;
  roadStreet: string;
  township: string;
  city: string;
  beneficiaries: BeneficiaryForm[];
  sumInsured: number;
  termYears: number;
  paymentFrequency: PaymentFrequency;
}

const INITIAL: FormState = {
  insuredName: "",
  gender: "MALE",
  fatherName: "",
  dateOfBirth: "1990-01-01",
  nrc: "",
  occupation: "",
  contactPhone: "",
  residenceNo: "",
  roadStreet: "",
  township: "",
  city: "",
  beneficiaries: [{ ...EMPTY_BENEFICIARY }],
  sumInsured: 50_000_000,
  termYears: 10,
  paymentFrequency: "ANNUAL"
};

function formFromQuote(quote: QuoteDetail): FormState {
  return {
    insuredName: quote.insuredName,
    gender: quote.gender,
    fatherName: quote.fatherName ?? "",
    dateOfBirth: quote.dateOfBirth,
    nrc: quote.nrc,
    occupation: quote.occupation,
    contactPhone: quote.contactPhone,
    residenceNo: quote.address.residenceNo,
    roadStreet: quote.address.roadStreet,
    township: quote.address.township,
    city: quote.address.city,
    beneficiaries:
      quote.beneficiaries.length > 0
        ? quote.beneficiaries.map((beneficiary) => ({
            name: beneficiary.name,
            gender: beneficiary.gender ?? "FEMALE",
            nrc: beneficiary.nrc ?? "",
            relationship: beneficiary.relationship,
            phone: beneficiary.phone ?? "",
            address: beneficiary.address ?? ""
          }))
        : [{ ...EMPTY_BENEFICIARY }],
    sumInsured: quote.sumInsured,
    termYears: quote.termYears,
    paymentFrequency: quote.paymentFrequency
  };
}

export default function NewQuote() {
  const { id } = useParams<{ id: string }>();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(INITIAL);
  const [validationError, setValidationError] = useState<string | null>(null);

  const existing = useQuery({
    queryKey: ["quote", id],
    queryFn: () => api.quote(id as string),
    enabled: editing
  });

  useEffect(() => {
    if (existing.data) {
      setForm(formFromQuote(existing.data));
    }
  }, [existing.data]);

  const save = useMutation({
    mutationFn: (input: CreateQuoteInput) =>
      editing && id ? api.updateQuote(id, input) : api.createQuote(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["quotes"] });
      if (id) {
        void queryClient.invalidateQueries({ queryKey: ["quote", id] });
      }
      navigate("/quotes", {
        state: {
          quoteNotice: {
            title: editing ? "Draft quote updated" : "Draft quote created",
            message: editing
              ? "Your changes have been saved. The quote is still a draft until you confirm it."
              : "Your quote has been saved as a draft. Review it on the Quotes page, then confirm a first payment method to issue a policy."
          }
        }
      });
    }
  });

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function updateBeneficiary(index: number, patch: Partial<BeneficiaryForm>) {
    setForm((current) => ({
      ...current,
      beneficiaries: current.beneficiaries.map((beneficiary, i) =>
        i === index ? { ...beneficiary, ...patch } : beneficiary
      )
    }));
  }

  function addBeneficiary() {
    setForm((current) =>
      current.beneficiaries.length >= MAX_BENEFICIARIES
        ? current
        : { ...current, beneficiaries: [...current.beneficiaries, { ...EMPTY_BENEFICIARY }] }
    );
  }

  function removeBeneficiary(index: number) {
    setForm((current) =>
      current.beneficiaries.length <= 1
        ? current
        : { ...current, beneficiaries: current.beneficiaries.filter((_, i) => i !== index) }
    );
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    setValidationError(null);
    if (!form.insuredName.trim() || !form.nrc.trim() || !form.occupation.trim()) {
      setValidationError("Insured name, NRC and occupation are required.");
      return;
    }
    if (form.beneficiaries.some((beneficiary) => !beneficiary.name.trim() || !beneficiary.relationship)) {
      setValidationError("Each beneficiary needs a full name and a relationship.");
      return;
    }
    save.mutate({
      productCode: "ENDOWMENT",
      sumInsured: Number(form.sumInsured),
      termYears: Number(form.termYears),
      paymentFrequency: form.paymentFrequency,
      insuredName: form.insuredName.trim(),
      gender: form.gender,
      fatherName: form.fatherName.trim() || undefined,
      dateOfBirth: form.dateOfBirth,
      nrc: form.nrc.trim(),
      occupation: form.occupation.trim(),
      contactPhone: form.contactPhone.trim(),
      address: {
        residenceNo: form.residenceNo.trim(),
        roadStreet: form.roadStreet.trim(),
        township: form.township.trim(),
        city: form.city.trim()
      },
      beneficiaries: form.beneficiaries.map((beneficiary) => ({
        name: beneficiary.name.trim(),
        gender: beneficiary.gender,
        nrc: beneficiary.nrc.trim() || undefined,
        relationship: beneficiary.relationship,
        phone: beneficiary.phone.trim() || undefined,
        address: beneficiary.address.trim() || undefined
      }))
    });
  }

  if (editing && existing.isLoading) {
    return (
      <div className="container page">
        <p className="muted">Loading quote…</p>
      </div>
    );
  }

  return (
    <div className="container page">
      <div className="page-head">
        <div>
          <h1>{editing ? "Edit draft quote" : "New quote"}</h1>
          <p className="muted">
            {editing
              ? "Update your draft quote. The premium is recalculated when you save."
              : "Tell us who is covered and how much cover you need. You can review everything before issuing a policy."}
          </p>
        </div>
        <Link className="btn btn-ghost" to="/quotes">
          Cancel
        </Link>
      </div>

      {(existing.error || validationError || save.error) && (
        <div className="alert alert-error">
          {existing.error
            ? errorMessage(existing.error)
            : validationError ?? errorMessage(save.error)}
        </div>
      )}

      <div className="info-note">
        <strong>{editing ? "Saving changes" : "What happens next"}</strong>
        <p>
          Fields marked <span className="required-mark">*</span> are required.{" "}
          {editing
            ? "Your changes update this draft quote; it remains a draft until confirmed."
            : "Saving creates a draft quote. No payment is taken until you confirm it from the Quotes page."}
        </p>
      </div>

      <form onSubmit={submit} className="quote-form">
        <section className="card">
          <h2>Insured person</h2>
          <p className="section-desc">Details of the person whose life is covered.</p>
          <div className="form-grid">
            <label className="field">
              <span>Full name</span>
              <input
                required
                value={form.insuredName}
                onChange={(e) => set("insuredName", e.target.value)}
                placeholder="As shown on NRC"
                autoComplete="name"
              />
            </label>
            <label className="field">
              <span>Gender</span>
              <select
                required
                value={form.gender}
                onChange={(e) => set("gender", e.target.value as Gender)}
              >
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
                <option value="OTHER">Other</option>
              </select>
            </label>
            <label className="field">
              <span>Date of birth</span>
              <input
                type="date"
                required
                max={new Date().toISOString().slice(0, 10)}
                value={form.dateOfBirth}
                onChange={(e) => set("dateOfBirth", e.target.value)}
                aria-describedby="quote-dob-hint"
              />
              <span className="field-hint" id="quote-dob-hint">
                Age at entry must be between 10 and 60 years.
              </span>
            </label>
            <label className="field">
              <span>Father's name</span>
              <input
                value={form.fatherName}
                onChange={(e) => set("fatherName", e.target.value)}
                placeholder="Optional"
              />
            </label>
            <label className="field">
              <span>NRC</span>
              <input
                required
                value={form.nrc}
                onChange={(e) => set("nrc", e.target.value)}
                placeholder="e.g. 12/ABC(N)123456"
              />
            </label>
            <label className="field">
              <span>Occupation</span>
              <input
                required
                value={form.occupation}
                onChange={(e) => set("occupation", e.target.value)}
                placeholder="e.g. Engineer, Teacher"
              />
            </label>
            <label className="field">
              <span>Contact phone</span>
              <input
                required
                value={form.contactPhone}
                onChange={(e) => set("contactPhone", e.target.value)}
                placeholder="e.g. 09 123 456 789"
                autoComplete="tel"
              />
            </label>
          </div>
        </section>

        <section className="card">
          <h2>Address</h2>
          <p className="section-desc">Current residential address of the insured person.</p>
          <div className="form-grid">
            <label className="field">
              <span>Residence no.</span>
              <input
                required
                value={form.residenceNo}
                onChange={(e) => set("residenceNo", e.target.value)}
                placeholder="e.g. No. 22"
              />
            </label>
            <label className="field">
              <span>Road / street</span>
              <input
                required
                value={form.roadStreet}
                onChange={(e) => set("roadStreet", e.target.value)}
                placeholder="e.g. Mingalar Road"
              />
            </label>
            <label className="field">
              <span>Township</span>
              <input
                required
                value={form.township}
                onChange={(e) => set("township", e.target.value)}
                placeholder="e.g. Hlaing"
              />
            </label>
            <label className="field">
              <span>City</span>
              <input
                required
                value={form.city}
                onChange={(e) => set("city", e.target.value)}
                placeholder="e.g. Yangon"
              />
            </label>
          </div>
        </section>

        <section className="card">
          <div className="section-head">
            <div>
              <h2>Beneficiaries</h2>
              <p className="muted small">
                Add up to {MAX_BENEFICIARIES} beneficiaries. Full name and relationship are
                required; the other details are optional.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-small btn-primary"
              onClick={addBeneficiary}
              disabled={form.beneficiaries.length >= MAX_BENEFICIARIES}
              title={
                form.beneficiaries.length >= MAX_BENEFICIARIES
                  ? `Maximum of ${MAX_BENEFICIARIES} beneficiaries`
                  : "Add another beneficiary"
              }
            >
              <span aria-hidden="true">+</span> Add beneficiary
            </button>
          </div>

          <div className="beneficiary-list">
            {form.beneficiaries.map((beneficiary, index) => (
              <div className="beneficiary-block" key={index}>
                <div className="beneficiary-head">
                  <h3>Beneficiary {index + 1}</h3>
                  {form.beneficiaries.length > 1 && (
                    <button
                      type="button"
                      className="btn btn-small btn-danger"
                      onClick={() => removeBeneficiary(index)}
                    >
                      Remove
                    </button>
                  )}
                </div>
                <div className="form-grid">
                  <label className="field">
                    <span>Full name</span>
                    <input
                      required
                      value={beneficiary.name}
                      onChange={(e) => updateBeneficiary(index, { name: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    <span>Relationship</span>
                    <select
                      required
                      value={beneficiary.relationship}
                      onChange={(e) => updateBeneficiary(index, { relationship: e.target.value })}
                    >
                      <option value="" disabled>
                        Select relationship
                      </option>
                      {RELATIONSHIPS.map((relationship) => (
                        <option key={relationship} value={relationship}>
                          {relationship}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>Gender</span>
                    <select
                      value={beneficiary.gender}
                      onChange={(e) => updateBeneficiary(index, { gender: e.target.value as Gender })}
                    >
                      <option value="MALE">Male</option>
                      <option value="FEMALE">Female</option>
                      <option value="OTHER">Other</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>NRC (optional)</span>
                    <input
                      value={beneficiary.nrc}
                      onChange={(e) => updateBeneficiary(index, { nrc: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    <span>Phone (optional)</span>
                    <input
                      value={beneficiary.phone}
                      onChange={(e) => updateBeneficiary(index, { phone: e.target.value })}
                      placeholder="e.g. 09 123 456 789"
                    />
                  </label>
                  <label className="field">
                    <span>Address (optional)</span>
                    <input
                      value={beneficiary.address}
                      onChange={(e) => updateBeneficiary(index, { address: e.target.value })}
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
          {form.beneficiaries.length >= MAX_BENEFICIARIES && (
            <p className="muted small beneficiary-limit">Maximum of {MAX_BENEFICIARIES} beneficiaries reached.</p>
          )}
        </section>

        <section className="card">
          <h2>Cover</h2>
          <p className="section-desc">
            Choose the cover amount, how long it lasts and how often you want to pay.
          </p>
          <div className="form-grid">
            <label className="field">
              <span>Sum insured (MMK)</span>
              <input
                type="number"
                min={1_000_000}
                max={50_000_000}
                step={100_000}
                required
                value={form.sumInsured}
                onChange={(e) => set("sumInsured", Number(e.target.value))}
                aria-describedby="quote-sum-hint"
              />
              <span className="field-hint" id="quote-sum-hint">
                Between MMK 1,000,000 and MMK 50,000,000.
              </span>
            </label>
            <label className="field">
              <span>Policy term</span>
              <select
                required
                value={form.termYears}
                onChange={(e) => set("termYears", Number(e.target.value))}
              >
                <option value={5}>5 years</option>
                <option value={7}>7 years</option>
                <option value={10}>10 years</option>
              </select>
              <span className="field-hint">Choose 5, 7 or 10 years.</span>
            </label>
            <label className="field">
              <span>Payment frequency</span>
              <select
                required
                value={form.paymentFrequency}
                onChange={(e) => set("paymentFrequency", e.target.value as PaymentFrequency)}
                aria-describedby="quote-frequency-hint"
              >
                <option value="MONTHLY">Monthly</option>
                <option value="QUARTERLY">Quarterly</option>
                <option value="SEMI_ANNUAL">Semi-annual</option>
                <option value="ANNUAL">Annual</option>
              </select>
              <span className="field-hint" id="quote-frequency-hint">
                Your first installment is recorded when you confirm the quote.
              </span>
            </label>
          </div>
        </section>

        <div className="form-actions">
          <Link className="btn btn-ghost" to="/quotes">
            Cancel
          </Link>
          <button className="btn btn-primary" type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : editing ? "Save changes" : "Create draft quote"}
          </button>
        </div>
      </form>
    </div>
  );
}
