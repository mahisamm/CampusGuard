import { ClipboardList, ImagePlus, Printer, X } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { ItemRow } from "@/components/app/item-card";
import { Button } from "@/components/clay/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/clay/card";
import { Alert, SkeletonRows } from "@/components/clay/feedback";
import { CharacterCount, Field, Input, Label, Select, Textarea } from "@/components/clay/field";
import { useToast } from "@/components/clay/toast";
import { ApiError } from "@/lib/api";
import { useActivity, useLogDeskItem, useUploadImage, useZones } from "@/lib/queries";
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

/**
 * Front-desk intake.
 *
 * Most items reach a university lost-and-found by being handed over a counter,
 * not by a student filling in a web form. Without a route for that, the shelf
 * behind the desk stays invisible and the system describes a fraction of what is
 * actually happening.
 *
 * Staff log the item on the finder's behalf and get a short tag code to write on
 * the label — the link between the database row and the object on the shelf.
 */
export default function DeskPage() {
  const toast = useToast();
  const { data: zones } = useZones();
  const { data: activity, isPending } = useActivity();
  const logItem = useLogDeskItem();
  const uploadImage = useUploadImage();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [zoneId, setZoneId] = useState("");
  const [location, setLocation] = useState("");
  const [handedInBy, setHandedInBy] = useState("");
  const [attachmentId, setAttachmentId] = useState<number | null>(null);
  const [preview, setPreview] = useState<{ url: string; size: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastTag, setLastTag] = useState<{ code: string; title: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function reset() {
    setTitle("");
    setDescription("");
    setCategory("");
    setZoneId("");
    setLocation("");
    setHandedInBy("");
    setAttachmentId(null);
    if (preview) URL.revokeObjectURL(preview.url);
    setPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    try {
      const result = await uploadImage.mutateAsync(file);
      setAttachmentId(result.attachmentId);
      setPreview({ url: URL.createObjectURL(file), size: result.sizeBytes });
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "That image could not be uploaded.");
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    try {
      const item = await logItem.mutateAsync({
        title: title.trim(),
        description: description.trim(),
        category,
        location: location.trim(),
        zoneId: zoneId ? Number(zoneId) : undefined,
        attachmentId: attachmentId ?? undefined,
        handedInBy: handedInBy.trim() || undefined,
      });

      setLastTag({ code: item.tagCode ?? "—", title: item.title });
      toast.success("Item logged", `Write tag ${item.tagCode} on the label.`);
      reset();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "That did not work. Try again.");
    }
  }

  const deskItems = (activity?.reportedItems ?? []).filter((item) => item.loggedAtDesk);
  const formValid =
    title.trim().length > 0 &&
    description.trim().length >= 10 &&
    category.length > 0 &&
    location.trim().length > 0;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="flex items-center gap-2 font-display text-3xl font-bold text-ink">
          <ClipboardList className="size-7 text-primary" aria-hidden="true" />
          Front desk
        </h1>
        <p className="mt-1 text-balance-pretty text-muted">
          Log an item somebody handed in, so its owner can find it without coming to the counter.
        </p>
      </header>

      {lastTag && (
        <Card elevation="lg" className="border-l-4 border-l-success p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-success-strong">Logged and published</p>
              <p className="mt-1 text-balance-pretty text-ink">{lastTag.title}</p>
              <p className="mt-3 text-xs font-bold uppercase tracking-wide text-subtle">
                Write this on the label
              </p>
              <p className="font-mono text-4xl font-bold tracking-[0.2em] text-ink">
                {lastTag.code}
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => window.print()} className="no-print">
                <Printer aria-hidden="true" />
                Print tag
              </Button>
              <Button variant="ghost" onClick={() => setLastTag(null)} className="no-print">
                Done
              </Button>
            </div>
          </div>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">New walk-in item</CardTitle>
          </CardHeader>
          <CardBody>
            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              {error && <Alert tone="danger">{error}</Alert>}

              <Field label="What is it?" required>
                <Input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Set of keys on a red lanyard"
                  maxLength={80}
                  required
                />
              </Field>

              <div className="space-y-2">
                <Field
                  label="Description"
                  required
                  hint="Enough for the owner to recognise it, without giving away the detail you will use to check them."
                >
                  <Textarea
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    placeholder="Four keys, small bottle-opener keyring, red fabric lanyard…"
                    rows={4}
                    maxLength={1000}
                    required
                  />
                </Field>
                <CharacterCount value={description} min={10} max={1000} />
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="desk-category">
                    Category
                    <span aria-hidden="true" className="ml-1 text-danger">
                      *
                    </span>
                  </Label>
                  <Select
                    id="desk-category"
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                    required
                  >
                    <option value="">Choose…</option>
                    {CATEGORIES.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="desk-zone">Where was it found?</Label>
                  <Select
                    id="desk-zone"
                    value={zoneId}
                    onChange={(event) => setZoneId(event.target.value)}
                  >
                    <option value="">Not known</option>
                    {zones?.map((zone) => (
                      <option key={zone.id} value={zone.id}>
                        {zone.label}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <Field label="Notes on where it was found" required>
                <Input
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                  placeholder="Handed in at the desk, found near the bike racks"
                  maxLength={160}
                  required
                />
              </Field>

              <Field
                label="Handed in by"
                hint="Optional. Recorded on the item so it is traceable if a question comes up later."
              >
                <Input
                  value={handedInBy}
                  onChange={(event) => setHandedInBy(event.target.value)}
                  placeholder="Name, or leave blank for anonymous"
                  maxLength={80}
                />
              </Field>

              <div>
                <Label className="mb-2 block">Photo</Label>
                {preview ? (
                  <div className="flex items-center gap-4">
                    <img
                      src={preview.url}
                      alt="Preview of the photo you selected"
                      className="size-24 rounded-clay-sm object-cover shadow-clay-sm"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        URL.revokeObjectURL(preview.url);
                        setPreview(null);
                        setAttachmentId(null);
                      }}
                    >
                      <X aria-hidden="true" />
                      Remove
                    </Button>
                  </div>
                ) : (
                  <label
                    className={cn(
                      "flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-clay-sm border-2 border-dashed border-line-strong p-5 text-sm font-semibold text-muted",
                      "hover:border-primary hover:bg-primary-soft/40",
                      "focus-within:outline-3 focus-within:outline-ring focus-within:outline-offset-2",
                    )}
                  >
                    <ImagePlus className="size-5" aria-hidden="true" />
                    {uploadImage.isPending ? "Uploading…" : "Take or choose a photo"}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      capture="environment"
                      className="sr-only"
                      onChange={(event) => void handleFile(event.target.files?.[0])}
                    />
                  </label>
                )}
                {preview && (
                  <p className="mt-2 text-xs text-muted">Uploaded · {fileSize(preview.size)}</p>
                )}
              </div>

              <Button type="submit" size="lg" block disabled={!formValid} loading={logItem.isPending}>
                Log item and get a tag
              </Button>
            </form>
          </CardBody>
        </Card>

        <div className="space-y-4">
          <h2 className="font-display text-xl font-bold text-ink">Recently logged</h2>
          {isPending ? (
            <SkeletonRows count={3} />
          ) : deskItems.length === 0 ? (
            <Card elevation="sm" className="p-6 text-center text-sm text-muted">
              Nothing logged at the desk yet.
            </Card>
          ) : (
            <ul className="space-y-3">
              {deskItems.slice(0, 8).map((item) => (
                <li key={item.id}>
                  <ItemRow item={item} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
