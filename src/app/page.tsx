import { Workspace } from '@/components/Workspace';
import { supabaseEnabled } from '@/lib/supabase/config';

export default function Home() {
  return (
    <>
      <section className="hero">
        <div className="container">
          <p className="eyebrow">IBM License Metric Tool · Audit readiness</p>
          <h1>
            Is your <span className="accent">ILMT</span> data complete?
          </h1>
          <p>
            Compare the ILMT audit snapshot with the active environment (vCenter, ServiceNow CMDB and Tanium) and
            find TLM_VM machines, servers without an agent, stale scans and conflicts between sources before an IBM audit does.
          </p>
        </div>
      </section>
      <Workspace historyEnabled={supabaseEnabled} />
    </>
  );
}
