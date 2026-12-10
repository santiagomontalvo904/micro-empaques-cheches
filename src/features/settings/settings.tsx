import { IconLink } from "@/components/ui/icon-action";
import { Heading, Panel } from "@/components/ui";

export function Settings() {
  return (
    <>
      <Heading title="Configuración" description="Accede a los catálogos de planta." />
      <Panel title="Catálogos">
        <ul className="settings-directory">
          <li>Operarios <IconLink icon="operator" label="Abrir Operarios" href="/operarios" /></li>
          <li>Máquinas por proceso <IconLink icon="machines" label="Abrir Máquinas por proceso" href="/maquinas-por-proceso" /></li>
        </ul>
      </Panel>
    </>
  );
}
