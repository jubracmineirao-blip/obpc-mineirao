import { SectionHeading, PageHeading } from "../components/ui"
import { ServiceTimes } from "./Home"
import { Agenda } from "./Agenda"

export function ServicesAgenda() {
  return <>
    <PageHeading title="Cultos e Agenda" />
    <section className="home-section service-times-section" aria-labelledby="regular-service-times">
      <SectionHeading><span id="regular-service-times">{"Hor\u00e1rios dos cultos"}</span></SectionHeading>
      <ServiceTimes showNext={false} />
    </section>
    <section className="home-section" aria-label="Agenda de eventos">
      <Agenda />
    </section>
  </>
}
