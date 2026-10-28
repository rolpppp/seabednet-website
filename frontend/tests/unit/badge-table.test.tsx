import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

afterEach(cleanup);

describe("Badge", () => {
  it("renders its word for all five statuses", () => {
    const statuses = ["ready", "processing", "failed", "neutral", "null"] as const;
    render(
      <div>
        {statuses.map((s) => (
          <Badge key={s} status={s}>{`word-${s}`}</Badge>
        ))}
      </div>,
    );
    for (const s of statuses) {
      const el = screen.getByText(`word-${s}`);
      expect(el.closest("[data-status]")?.getAttribute("data-status")).toBe(s);
    }
  });

  it("requires children (type-level)", () => {
    // Never called: only type-checked by `tsc --noEmit`.
    const typeOnly = () => (
      // @ts-expect-error children (the status word) is required
      <Badge status="ready" />
    );
    expect(typeOnly).toBeTypeOf("function");
  });
});

describe("Table", () => {
  it("renders a labelled, focusable scroll region", () => {
    render(
      <Table label="Example table">
        <TableBody>
          <TableRow>
            <TableCell>x</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    const region = screen.getByRole("region", { name: "Example table" });
    expect(region.getAttribute("tabindex")).toBe("0");
    expect(region.querySelector("table")).toBeTruthy();
  });

  it("requires label (type-level)", () => {
    const typeOnly = () => (
      // @ts-expect-error label is required
      <Table>
        <TableBody />
      </Table>
    );
    expect(typeOnly).toBeTypeOf("function");
  });

  it("renders the group, numeric, muted and strong variants", () => {
    render(
      <Table label="Variants">
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead group colSpan={2}>Group heading</TableHead>
          </TableRow>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead numeric>Col A</TableHead>
            <TableHead numeric>Col B</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>Example A</TableCell>
            <TableCell numeric strong>7</TableCell>
            <TableCell numeric muted>5</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    const group = screen.getByText("Group heading");
    expect(group.getAttribute("data-group")).toBe("true");
    expect(group.getAttribute("colspan")).toBe("2");
    expect(screen.getByText("Col A").getAttribute("data-numeric")).toBe("true");
    expect(screen.getByText("7").getAttribute("data-strong")).toBe("true");
    expect(screen.getByText("5").getAttribute("data-muted")).toBe("true");
    expect(screen.getByText("Example A").getAttribute("data-muted")).toBeNull();
  });
});

describe("Tabs", () => {
  it("arrow keys move between triggers", async () => {
    render(
      <Tabs defaultValue="one">
        <TabsList aria-label="Example views">
          <TabsTrigger value="one">One</TabsTrigger>
          <TabsTrigger value="two">Two</TabsTrigger>
        </TabsList>
        <TabsContent value="one">first</TabsContent>
        <TabsContent value="two">second</TabsContent>
      </Tabs>,
    );
    const one = screen.getByRole("tab", { name: "One" });
    const two = screen.getByRole("tab", { name: "Two" });
    one.focus();
    fireEvent.keyDown(one, { key: "ArrowRight" });
    await waitFor(() => expect(document.activeElement).toBe(two));
  });

  it("forceMount passes through TabsContent", () => {
    render(
      <Tabs defaultValue="one">
        <TabsList aria-label="Example views">
          <TabsTrigger value="one">One</TabsTrigger>
          <TabsTrigger value="two">Two</TabsTrigger>
        </TabsList>
        <TabsContent value="one">first</TabsContent>
        <TabsContent value="two" forceMount>
          second
        </TabsContent>
      </Tabs>,
    );
    expect(document.body.textContent).toContain("second");
  });
});
