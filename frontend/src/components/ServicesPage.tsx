import { createService, deleteService, fetchServices, updateService } from "../api";
import type { Service } from "../types";
import { Badge } from "../ui";
import { money } from "../format";
import { CrudPage } from "./CrudPage";
import { Item } from "./ListPage";

type Form = Omit<Service, "id" | "created_at" | "updated_at">;
const BLANK: Form = { name: "", description: "", price: null, duration_minutes: null, status: "active" };

export function ServicesPage() {
  return (
    <CrudPage<Service, Form>
      title="Serviços" noun="serviço" newLabel="Novo serviço" editLabel="Editar" deleteText="Eliminar serviço?" empty="Ainda não há serviços."
      sub={(items) => `${items.length} no catálogo`}
      search={(s) => s.name}
      load={fetchServices} create={createService} update={updateService} remove={deleteService}
      blank={BLANK}
      toForm={({ id, created_at, updated_at, ...s }) => ({ ...s, description: s.description ?? "" })}
      fields={[
        { key: "name", label: "Nome", required: true },
        { key: "description", label: "Descrição", type: "textarea" },
        { key: "price", label: "Preço (AOA)", type: "number" },
        { key: "duration_minutes", label: "Duração (minutos)", type: "number" },
        { key: "status", label: "Estado", type: "chips", options: [["active", "Ativo"], ["inactive", "Inativo"]] },
      ]}
      render={(s, edit) => (
        <Item title={s.name} text={s.description}
          badges={<Badge tone={s.status === "active" ? "success" : "neutral"}>{s.status === "active" ? "Ativo" : "Inativo"}</Badge>}
          meta={s.duration_minutes != null ? `${s.duration_minutes} minutos` : undefined}
          amount={money(s.price)}
        >
          <button type="button" className="act" onClick={edit}>Editar</button>
        </Item>
      )}
    />
  );
}
