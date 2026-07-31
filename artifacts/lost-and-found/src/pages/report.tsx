import { ImagePlus, Send, X } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/clay/button";
import { Card } from "@/components/clay/card";
import { ClayBackpack, ClayKeys } from "@/components/clay/clay-3d";
import { Alert } from "@/components/clay/feedback";
import { CharacterCount, Field, Input, Label, Select, Textarea } from "@/components/clay/field";
import { useToast } from "@/components/clay/toast";
import { ApiError } from "@/lib/api";
import { useCreateItem, useUploadImage, useZones } from "@/lib/queries";
import { cn, fileSize } from "@/lib/utils";

const CATEGORIES = [
  "Electronics",
  "Bags",
  "Clothing",
  "Books",
  "Keys",
  "ID Cards",
  "Wallets",
  "Documents",
  "Jewellery",
  "Accessories",
  "Sports Equipment",
  "Other",
];

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const DESCRIPTION_MIN = 10;
const DESCRIPTION_MAX = 1000;

export default function ReportPage() {
  const [, navigate] = useLocation();
  const toast = useToast();
  const { data: zones } = useZones();
  const createItem = useCreateItem();
  const uploadImage = useUploadImage();

  const [type, setType] = useState<"found" | "lost">("found");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [zoneId, setZoneId] = useState("");
  const [location, setLocation] = useState("");
  const [occurredAt, setOccurredAt] = useState("");
  const [attachmentId, setAttachmentId] = useState<number | null>(null);
  const [preview, setPreview] = useState<{ url: string; size: number } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setFormError(null);

    if (file.size > MAX_UPLOAD_BYTES) {
      setFormError(`That image is ${fileSize(file.size)}. The limit is 5 MB.`);
      return;
    }

    // Upload immediately rather than at submit: the user gets the failure now,
    // while they still have the file selected, instead of after filling the form.
    try {
      const result = await uploadImage.mutateAsync(file);
      setAttachmentId(result.attachmentId);
      setPreview({ url: URL.createObjectURL(file), size: result.sizeBytes });
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : "That image could not be uploaded.");
    }
  }

  function clearImage() {
    if (preview) URL.revokeObjectURL(preview.url);
    setPreview(null);
    setAttachmentId(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    try {
      const item = await createItem.mutateAsync({
        type,
        title: title.trim(),
        description: description.trim(),
        category,
        location: location.trim(),
        zoneId: zoneId ? Number(zoneId) : undefined,
        attachmentId: attachmentId ?? undefined,
        occurredAt: occurredAt ? new Date(occurredAt).toISOString() : undefined,
      });

      toast.success(
        "Report published",
        "We are already checking it against everything else on campus.",
      );
      navigate(`/item/${item.id}`);
    } catch (error) {
      if (error instanceof ApiError) {
        setFieldErrors(error.fields ?? {});
        setFormError(error.message);
      } else {
        setFormError("Something went wrong. Please try again.");
      }
    }
  }

  const busy = createItem.isPending || uploadImage.isPending;
  const formValid =
    title.trim().length > 0 &&
    description.trim().length >= DESCRIPTION_MIN &&
    category.length > 0 &&
    location.trim().length > 0;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <h1 className="font-display text-3xl font-bold text-ink">Report an item</h1>
        <p className="mt-1 text-balance-pretty text-muted">
          The more precisely you describe it, the better the matcher works — and the easier it is to
          tell a genuine owner from a chancer.
        </p>
      </header>

      <form onSubmit={handleSubmit} className="space-y-6" noValidate>
        {formError && <Alert tone="danger">{formError}</Alert>}

        {/* ---------------------------------------------------------------- */}
        {/* Type                                                              */}
        {/* ---------------------------------------------------------------- */}
        <Card className="p-6">
          <fieldset>
            <legend className="mb-4 text-base font-bold text-ink">
              What are you reporting?
            </legend>

            <div className="grid gap-4 sm:grid-cols-2">
              {(
                [
                  {
                    value: "found",
                    art: ClayKeys,
                    tone: "mint",
                    title: "I found something",
                    body: "You have it, or handed it to the desk.",
                  },
                  {
                    value: "lost",
                    art: ClayBackpack,
                    tone: "coral",
                    title: "I lost something",
                    body: "You are hoping somebody hands it in.",
                  },
                ] as const
              ).map((option) => {
                const Art = option.art;
                const selected = type === option.value;
                return (
                  <label
                    key={option.value}
                    className={cn(
                      "group flex cursor-pointer flex-col items-center gap-2 rounded-clay p-5 text-center transition-all",
                      "focus-within:outline-3 focus-within:outline-ring focus-within:outline-offset-2",
                      selected
                        ? option.value === "found"
                          ? "bg-success-soft shadow-clay ring-2 ring-success"
                          : "bg-danger-soft shadow-clay ring-2 ring-danger"
                        : "clay-well hover:bg-surface",
                    )}
                  >
                    <input
                      type="radio"
                      name="type"
                      value={option.value}
                      checked={selected}
                      onChange={() => setType(option.value)}
                      className="sr-only"
                    />
                    {/* The object grows a little when its option is the chosen
                        one. Scale is the reinforcement, never the signal — the
                        ring, the background and the radio state all carry it. */}
                    <span
                      className={cn(
                        "size-20 transition-transform duration-300",
                        selected
                          ? "motion-safe:scale-110"
                          : "opacity-70 motion-safe:group-hover:scale-105",
                      )}
                    >
                      <Art tone={option.tone} float={selected} />
                    </span>
                    <span className="font-display text-base font-bold text-ink">{option.title}</span>
                    <span className="text-xs text-muted">{option.body}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        </Card>

        {/* ---------------------------------------------------------------- */}
        {/* Details                                                           */}
        {/* ---------------------------------------------------------------- */}
        <Card className="space-y-5 p-6">
          <Field label="Title" required error={fieldErrors.title} hint="A short, plain description.">
            <Input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Black leather laptop bag"
              maxLength={80}
              required
            />
          </Field>

          <div className="space-y-2">
            <Field
              label="Description"
              required
              error={fieldErrors.description}
              hint={
                type === "found"
                  ? "Describe the outside, but keep one identifying detail to yourself — it is how you will check a claimant is genuine."
                  : "Include marks, contents, stickers, damage. Anything that makes it recognisably yours."
              }
            >
              <Textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Broken zip pull on the front pocket, grey charger and a blue notebook inside…"
                rows={5}
                maxLength={DESCRIPTION_MAX}
                required
              />
            </Field>
            <CharacterCount value={description} min={DESCRIPTION_MIN} max={DESCRIPTION_MAX} />
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="category-select">
                Category
                <span aria-hidden="true" className="ml-1 text-danger">
                  *
                </span>
              </Label>
              <Select
                id="category-select"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                required
              >
                <option value="">Choose a category…</option>
                {CATEGORIES.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </Select>
              {fieldErrors.category && (
                <p role="alert" className="text-sm font-semibold text-danger-strong">
                  {fieldErrors.category}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="when-input">
                When {type === "found" ? "did you find it" : "did you lose it"}?
              </Label>
              <Input
                id="when-input"
                type="datetime-local"
                value={occurredAt}
                onChange={(event) => setOccurredAt(event.target.value)}
                // A future timestamp is never meaningful for either direction.
                max={new Date().toISOString().slice(0, 16)}
              />
            </div>
          </div>
        </Card>

        {/* ---------------------------------------------------------------- */}
        {/* Where                                                             */}
        {/* ---------------------------------------------------------------- */}
        <Card className="space-y-5 p-6">
          <div className="space-y-2">
            <Label htmlFor="zone-select">Campus location</Label>
            <Select
              id="zone-select"
              value={zoneId}
              onChange={(event) => setZoneId(event.target.value)}
            >
              <option value="">Not sure / somewhere else</option>
              {zones?.map((zone) => (
                <option key={zone.id} value={zone.id}>
                  {zone.label}
                  {zone.isDesk ? " (lost & found desk)" : ""}
                </option>
              ))}
            </Select>
            <p className="text-sm text-muted">
              Picking a place from the list is what lets the matcher pair reports by proximity — and
              it feeds the campus loss map.
            </p>
          </div>

          <Field
            label="Exact spot"
            required
            error={fieldErrors.location}
            hint="The detail a person would need to picture it."
          >
            <Input
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              placeholder="Second floor, on the table nearest the printers"
              maxLength={160}
              required
            />
          </Field>
        </Card>

        {/* ---------------------------------------------------------------- */}
        {/* Photo                                                             */}
        {/* ---------------------------------------------------------------- */}
        <Card className="p-6">
          <h2 className="mb-1 text-base font-bold text-ink">Photo</h2>
          <p className="mb-4 text-sm text-muted">
            Optional, but it roughly doubles the chance of a match being spotted.
          </p>

          {preview ? (
            <div className="flex flex-wrap items-center gap-4">
              <img
                src={preview.url}
                alt="Preview of the photo you selected"
                className="size-32 rounded-clay-sm object-cover shadow-clay-sm"
              />
              <div className="space-y-2">
                <p className="text-sm font-semibold text-ink">Uploaded · {fileSize(preview.size)}</p>
                <Button type="button" variant="ghost" size="sm" onClick={clearImage}>
                  <X aria-hidden="true" />
                  Remove photo
                </Button>
              </div>
            </div>
          ) : (
            <label
              className={cn(
                "flex min-h-11 cursor-pointer flex-col items-center justify-center gap-2 rounded-clay border-2 border-dashed border-line-strong p-8 text-center transition-colors",
                "hover:border-primary hover:bg-primary-soft/40",
                "focus-within:outline-3 focus-within:outline-ring focus-within:outline-offset-2",
              )}
            >
              <ImagePlus className="size-8 text-muted" aria-hidden="true" />
              <span className="font-bold text-ink">
                {uploadImage.isPending ? "Uploading…" : "Choose a photo"}
              </span>
              <span className="text-xs text-muted">JPEG, PNG or WebP · up to 5 MB</span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                className="sr-only"
                onChange={(event) => void handleFile(event.target.files?.[0])}
                disabled={uploadImage.isPending}
              />
            </label>
          )}
        </Card>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" onClick={() => navigate("/feed")}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="lg"
            disabled={!formValid}
            loading={busy}
            loadingLabel="Publishing your report"
          >
            <Send aria-hidden="true" />
            Publish report
          </Button>
        </div>
      </form>
    </div>
  );
}
