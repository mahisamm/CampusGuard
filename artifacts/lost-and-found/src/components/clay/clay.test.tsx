import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { Button } from "./button";
import { Field, Input } from "./field";
import { ClaimStatusBadge, ItemStatusBadge, ItemTypeBadge } from "./badge";
import { Segmented } from "./segmented";
import { Alert, EmptyState } from "./feedback";
import { PackageSearch } from "lucide-react";

describe("Button", () => {
  it("has no accessibility violations", async () => {
    const { container } = render(<Button>Save report</Button>);
    expect(await axe(container)).toHaveNoViolations();
  });

  it("announces a busy state rather than only showing a spinner", () => {
    render(<Button loading loadingLabel="Publishing your report">Publish</Button>);

    const button = screen.getByRole("button");
    expect(button).toHaveAttribute("aria-busy", "true");
    // A spinner is a purely visual cue; without this a screen-reader user gets
    // no signal that anything is happening.
    expect(screen.getByText("Publishing your report")).toBeInTheDocument();
  });

  it("cannot be activated while loading", async () => {
    const onClick = vi.fn();
    render(<Button loading onClick={onClick}>Submit</Button>);

    await userEvent.click(screen.getByRole("button"));
    expect(onClick).not.toHaveBeenCalled();
  });

  it("meets the 44px minimum target size for icon buttons", () => {
    render(
      <Button size="icon" aria-label="Close">
        <span />
      </Button>,
    );
    // size-11 is 2.75rem = 44px, the WCAG 2.2 (2.5.8) floor.
    expect(screen.getByRole("button", { name: "Close" }).className).toContain("size-11");
  });
});

describe("Field", () => {
  it("associates label, hint and error with the control", () => {
    render(
      <Field label="Campus email" hint="We send a code here." error="That address is not recognised." required>
        <Input />
      </Field>,
    );

    const input = screen.getByLabelText(/Campus email/);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-required", "true");

    // Both the hint and the error must be reachable from the input, or a
    // screen-reader user hears the label and nothing explaining the failure.
    const describedBy = input.getAttribute("aria-describedby") ?? "";
    expect(describedBy.split(" ")).toHaveLength(2);
    expect(screen.getByText("We send a code here.")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("That address is not recognised.");
  });

  it("marks required fields for assistive tech, not only with an asterisk", () => {
    render(
      <Field label="Title" required>
        <Input />
      </Field>,
    );
    expect(screen.getByText("(required)")).toBeInTheDocument();
  });

  it("has no accessibility violations", async () => {
    const { container } = render(
      <Field label="Description" hint="Be specific.">
        <Input />
      </Field>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("Status badges", () => {
  it("never relies on colour alone", () => {
    // Roughly one in twelve men cannot distinguish these hues; the word is
    // what actually carries the status.
    const { rerender } = render(<ItemStatusBadge status="returned" />);
    expect(screen.getByText("Returned")).toBeInTheDocument();

    rerender(<ItemStatusBadge status="unclaimed" />);
    expect(screen.getByText("Unclaimed")).toBeInTheDocument();

    rerender(<ClaimStatusBadge status="awaiting_handover" />);
    expect(screen.getByText("Handover in progress")).toBeInTheDocument();

    rerender(<ItemTypeBadge type="lost" />);
    expect(screen.getByText("Lost")).toBeInTheDocument();
  });
});

describe("Segmented control", () => {
  const options = [
    { value: "all", label: "Everything" },
    { value: "lost", label: "Lost" },
    { value: "found", label: "Found" },
  ];

  it("is a radio group with a single tab stop", () => {
    render(<Segmented label="Filter by type" value="all" onChange={() => {}} options={options} />);

    expect(screen.getByRole("radiogroup", { name: "Filter by type" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Everything/ })).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("radio", { name: /Lost/ })).toHaveAttribute("tabindex", "-1");
  });

  it("moves between options with the arrow keys", async () => {
    const onChange = vi.fn();
    render(<Segmented label="Filter by type" value="all" onChange={onChange} options={options} />);

    const selected = screen.getByRole("radio", { name: /Everything/ });
    selected.focus();
    await userEvent.keyboard("{ArrowRight}");

    expect(onChange).toHaveBeenCalledWith("lost");
  });

  it("wraps around at the ends", async () => {
    const onChange = vi.fn();
    render(<Segmented label="Filter by type" value="all" onChange={onChange} options={options} />);

    screen.getByRole("radio", { name: /Everything/ }).focus();
    await userEvent.keyboard("{ArrowLeft}");

    expect(onChange).toHaveBeenCalledWith("found");
  });

  it("has no accessibility violations", async () => {
    const { container } = render(
      <Segmented label="Filter by type" value="lost" onChange={() => {}} options={options} />,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("Alert", () => {
  it("interrupts for errors but not for information", () => {
    const { rerender } = render(<Alert tone="danger">Your code has expired.</Alert>);
    // Assertive: the user's action failed and they need to know now.
    expect(screen.getByRole("alert")).toBeInTheDocument();

    rerender(<Alert tone="info">Nobody has claimed this yet.</Alert>);
    // Polite: never cut across what someone is reading.
    expect(screen.getByRole("status")).toBeInTheDocument();
  });
});

describe("EmptyState", () => {
  it("has no accessibility violations", async () => {
    const { container } = render(
      <EmptyState
        icon={PackageSearch}
        title="Nothing here yet"
        description="Report something you have lost."
      />,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
