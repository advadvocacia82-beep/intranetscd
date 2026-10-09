import { fireEvent, render, screen, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import DataFormularioInput from "./DataFormularioInput";

afterEach(cleanup);

describe("Data do formulário", () => {
  it("permite digitar a data brasileira e mantém o valor ISO", () => {
    const onChange = vi.fn();
    render(<DataFormularioInput id="nascimento" valor="" onChange={onChange} />);
    fireEvent.change(screen.getByPlaceholderText("dd/mm/aaaa"), { target: { value: "15031985" } });
    expect(onChange).toHaveBeenLastCalledWith("1985-03-15");
  });

  it("não salva datas inexistentes", () => {
    const onChange = vi.fn();
    render(<DataFormularioInput id="nascimento" valor="" onChange={onChange} />);
    fireEvent.change(screen.getByPlaceholderText("dd/mm/aaaa"), { target: { value: "31022000" } });
    expect(onChange).toHaveBeenLastCalledWith("");
  });
});