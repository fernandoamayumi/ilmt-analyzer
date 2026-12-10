import { Workspace } from '@/components/Workspace';
import { supabaseEnabled } from '@/lib/supabase/config';

export default function Home() {
  return (
    <>
      <section className="hero">
        <div className="container">
          <p className="eyebrow">IBM License Metric Tool · Auditoria</p>
          <h1>
            Integridade e totalidade do <span className="accent">ILMT</span>
          </h1>
          <p>
            Compare o audit snapshot do ILMT com o ambiente ativo do cliente (vCenter, CMDB/ServiceNow e Tanium) e
            encontre TLM_VM, máquinas sem agente, registros desatualizados e conflitos entre fontes.
          </p>
        </div>
      </section>
      <Workspace historyEnabled={supabaseEnabled} />
    </>
  );
}
