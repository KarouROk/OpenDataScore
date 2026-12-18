const PARTS = [
  {
    name: "Freshness",
    weight: 30,
    text: `Each dataset can declare how often it is updated (daily, monthly, yearly…). If the last
      change is within that interval it scores 100. The score then falls in a straight line and
      reaches 0 at three times the interval. Datasets that promise no schedule are left out
      rather than given 0, because "irregular" is an honest answer.`,
  },
  {
    name: "Links",
    weight: 30,
    text: `One download link per dataset is requested every week. A link only counts as broken
      after it has failed in two weekly checks in a row, so a server that is down for an
      afternoon does not count against anyone.`,
  },
  {
    name: "Licence",
    weight: 20,
    text: `Based on the opendata.swiss terms of use. Open use scores 100. Having to name the source
      costs 25 points, needing permission for commercial use costs 50, both together cost 75.
      A missing licence scores 0.`,
  },
  {
    name: "Completeness",
    weight: 20,
    text: `A checklist of metadata that helps people find and use a dataset: description (20),
      keywords (15), theme (15), contact (15), a real file format (15), geographic coverage (10)
      and time coverage (10).`,
  },
];

export default function Method() {
  return (
    <section className="block method" id="method">
      <div className="section-head">
        <h2>How the scores work</h2>
        <p>
        Every dataset gets four scores from 0 to 100. The overall score is a weighted average;
        when a part cannot be scored, the other weights are scaled up to fill the gap. A
        publisher&apos;s score is the median of its datasets, and only publishers with five or
        more datasets are shown.
        </p>
      </div>
      <div className="method-grid">
        {PARTS.map((part) => (
          <div key={part.name} className="method-item">
            <h3>
              {part.name}
              <span className="weight">{part.weight}% of the overall score</span>
            </h3>
            <p>{part.text}</p>
          </div>
        ))}
      </div>
      <p className="method-limits">
        <strong>What this does not measure.</strong> The scores look at metadata and links only,
        never at the data itself. A dataset can score low here and still be accurate and useful.
        Many datasets are harvested automatically from other portals, so their metadata is not
        always in the publisher&apos;s direct hands. Read the scores as a view of the catalogue,
        not as a verdict on anyone&apos;s work.
      </p>
    </section>
  );
}
