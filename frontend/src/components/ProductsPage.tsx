import { createProduct, deleteProduct, fetchProducts, updateProduct } from "../api";
import type { Product } from "../types";
import { Badge } from "../ui";
import { money } from "../format";
import { CrudPage } from "./CrudPage";
import { Item } from "./ListPage";

type Form = Omit<Product, "id" | "created_at" | "updated_at">;
const BLANK: Form = { name: "", description: "", price: null, stock: null, stock_min: null, deposit_percent: null, status: "active" };

export function ProductsPage() {
  return (
    <CrudPage<Product, Form>
      title="Produtos" noun="produto" newLabel="Novo produto" editLabel="Editar" deleteText="Eliminar produto?" empty="Ainda não há produtos."
      sub={(items) => `${items.length} no catálogo`}
      search={(p) => p.name}
      load={fetchProducts} create={createProduct} update={updateProduct} remove={deleteProduct}
      blank={BLANK}
      toForm={({ id, created_at, updated_at, ...p }) => ({ ...p, description: p.description ?? "" })}
      fields={[
        { key: "name", label: "Nome", required: true },
        { key: "description", label: "Descrição", type: "textarea" },
        { key: "price", label: "Preço (AOA)", type: "number" },
        { key: "stock", label: "Stock", type: "number" },
        { key: "stock_min", label: "Avisar quando o stock chegar a", type: "number" },
        { key: "deposit_percent", label: "Depósito antecipado (%)", type: "number", placeholder: "Opcional" },
        { key: "status", label: "Estado", type: "chips", options: [["active", "Ativo"], ["inactive", "Inativo"]] },
      ]}
      render={(p, edit) => (
        <Item title={p.name} text={p.description}
          badges={<>
            <Badge tone={p.status === "active" ? "success" : "neutral"}>{p.status === "active" ? "Ativo" : "Inativo"}</Badge>
            {p.stock !== null && p.stock_min !== null && p.stock <= p.stock_min && <Badge tone="danger">Stock baixo</Badge>}
          </>}
          meta={[`Stock: ${p.stock ?? "—"}`, p.deposit_percent ? `Depósito de ${p.deposit_percent}%` : ""].filter(Boolean).join(" · ")}
          amount={money(p.price)}
        >
          <button type="button" className="act" onClick={edit}>Editar</button>
        </Item>
      )}
    />
  );
}
