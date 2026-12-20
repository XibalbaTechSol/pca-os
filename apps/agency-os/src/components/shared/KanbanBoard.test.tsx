import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import KanbanBoard, { type KanbanColumn } from "./KanbanBoard";

interface Item {
  id: string;
  title: string;
  stage: string;
}

const columns: KanbanColumn[] = [
  { id: "todo", title: "To do", accent: "bg-sky-400" },
  { id: "doing", title: "Doing", wipLimit: 1 },
  { id: "done", title: "Done" },
];

const items: Item[] = [
  { id: "a", title: "Alpha", stage: "todo" },
  { id: "b", title: "Beta", stage: "doing" },
];

function setup(overrides: Partial<Parameters<typeof KanbanBoard<Item>>[0]> = {}) {
  const onMove = vi.fn();
  const onCardClick = vi.fn();
  const onCreate = vi.fn();
  const utils = render(
    <KanbanBoard
      items={items}
      columns={columns}
      getItemId={(item) => item.id}
      getColumnId={(item) => item.stage}
      getItemLabel={(item) => item.title}
      renderCard={(item) => <span>{item.title}</span>}
      onMove={onMove}
      onCardClick={onCardClick}
      onCreate={onCreate}
      {...overrides}
    />,
  );
  return { ...utils, onMove, onCardClick, onCreate };
}

describe("KanbanBoard", () => {
  it("renders one column per stage with the cards bucketed by getColumnId", () => {
    setup();

    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    const todo = screen.getByRole("listitem", { name: "To do" });
    const doing = screen.getByRole("listitem", { name: "Doing" });
    expect(within(todo).getByText("Alpha")).toBeTruthy();
    expect(within(doing).getByText("Beta")).toBeTruthy();
    expect(within(todo).queryByText("Beta")).toBeNull();
  });

  it("shows an empty-column hint", () => {
    setup();
    const done = screen.getByRole("listitem", { name: "Done" });
    expect(within(done).getByText("Drop items here")).toBeTruthy();
  });

  it("moves a card to another column on drop", async () => {
    const { onMove } = setup();

    const card = screen.getByRole("button", { name: "Alpha" });
    const target = screen.getByRole("listitem", { name: "Doing" });

    fireEvent.dragStart(card, {
      dataTransfer: { setData: vi.fn(), effectAllowed: "move" },
    });
    fireEvent.dragOver(target, { dataTransfer: { dropEffect: "move" } });
    fireEvent.drop(target, { dataTransfer: { getData: () => "a" } });

    await waitFor(() =>
      expect(onMove).toHaveBeenCalledWith(items[0], "todo", "doing"),
    );
  });

  it("supports keyboard moves with Alt + Arrow", async () => {
    const { onMove } = setup();

    fireEvent.keyDown(screen.getByRole("button", { name: "Alpha" }), {
      key: "ArrowRight",
      altKey: true,
    });

    await waitFor(() =>
      expect(onMove).toHaveBeenCalledWith(items[0], "todo", "doing"),
    );
  });

  it("does not render a move affordance without onMove", () => {
    setup({ onMove: undefined });
    const card = screen.getByRole("button", { name: "Alpha" });
    expect(card.getAttribute("draggable")).toBe("false");
  });

  it("collapses and expands a column", () => {
    setup();
    const todo = screen.getByRole("listitem", { name: "To do" });

    fireEvent.click(within(todo).getByTitle("Collapse column"));
    expect(within(todo).queryByText("Alpha")).toBeNull();

    fireEvent.click(within(todo).getByTitle("Expand column"));
    expect(within(todo).getByText("Alpha")).toBeTruthy();
  });

  it("warns when a column exceeds its WIP limit", () => {
    setup({
      items: [
        { id: "a", title: "Alpha", stage: "doing" },
        { id: "b", title: "Beta", stage: "doing" },
      ],
    });
    expect(screen.getByRole("img", { name: "Over WIP limit" })).toBeTruthy();
  });

  it("fires selection and quick-add callbacks", () => {
    const { onCardClick, onCreate } = setup();

    fireEvent.click(screen.getByRole("button", { name: "Alpha" }));
    expect(onCardClick).toHaveBeenCalledWith(items[0]);

    const todo = screen.getByRole("listitem", { name: "To do" });
    fireEvent.click(within(todo).getByRole("button", { name: "Add item" }));
    expect(onCreate).toHaveBeenCalledWith("todo");
  });
});
