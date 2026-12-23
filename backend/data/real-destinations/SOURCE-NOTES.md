# Sources and method

## Wikidata structured facts

- Source endpoint: https://query.wikidata.org/sparql
- Entity source links: https://www.wikidata.org/wiki/ followed by the row ID.
- License: CC0, https://www.wikidata.org/wiki/Wikidata:Licensing
- Retrieval date: 2026-11-04.
- Selection: country India (P17 Q668), coordinate location (P625), English label, and an instance/subclass path into one of the place classes recorded in source-queries/.
- Candidate classes include museums, forts, palaces, archaeological sites, temples, monasteries, beaches, waterfalls, caves, lakes, national parks, wildlife sanctuaries, botanical gardens, zoos and hill stations.
- Wikimedia sitelink count is retained as a source feature. It is NOT a visitor count, crowd measurement, rating or proof that a place is a hidden gem.

## Administrative names and locations

State assignment uses a point-in-polygon join to the downloaded geoBoundaries IND ADM1 snapshot:

https://www.geoboundaries.org/api/current/gbOpen/IND/ADM1/

The exact metadata is retained in sources/india-adm1-metadata.json. It reports DataMeet India community / Election Commission of India as source and CC BY 2.5 India:

https://github.com/datameet/maps
https://creativecommons.org/licenses/by/2.5/in/

The metadata's boundaryYearRepresented is 2011, although the delivered geometry contains 36 named administrative units, including later reorganizations. This source inconsistency is retained and disclosed. Treat the spatial state assignment as a dataset annotation, not an authoritative legal boundary or proof of the latest administrative division.

When a current state/UT was available through Wikidata's P131 administrative ancestry, it was compared with the spatial assignment. Known disagreements were excluded. District labels are extracted only when the retrieved ancestry identifies a district; otherwise the district is blank. Administrative Area is a separate source label and is not silently relabeled as District.

No reverse-geocoding search guess is labeled as independently verified. Coordinate Status explicitly identifies a source-provided reference. Please audit boundary-adjacent places and site entrances before publishing directions.

## Wikimedia Commons images

File identity is taken from the place's Wikidata P18 image statement. Commons imageinfo metadata was used to obtain the thumbnail URL, file-description URL, artist and license. Obvious map/logo/flag/diagram filenames, unavailable metadata, unsupported license classes and images below the minimum metadata dimensions were excluded.

API: https://commons.wikimedia.org/w/api.php
Reusing content: https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia

Every selected row links a distinct file. Selection uses CC0, public-domain and Creative Commons Attribution / Attribution-ShareAlike variants returned by Commons. Preserve source, author and license links when displaying photographs. A photo file's license does not change the Wikidata facts' CC0 status. The CSV/JSON references files; the export does not redistribute 2,500 copied image files or claim that all photographs have been downloaded and decoded.

## What is intentionally not fabricated

- Actual travel or accommodation prices.
- Actual crowd levels or visitor counts.
- Tourist review ratings.
- Verified seasonal suitability.
- Empirical recommendation accuracy.

These fields need reliable external evidence or an explicitly documented estimation method. They must not be filled with random numbers merely to make an interface appear complete.

## Selection limits

This is a curated subset of the retrieved Wikimedia coverage, not an exhaustive tourism census or an unbiased sample of India. It covers 35 states/UTs; Lakshadweep is absent from this selected photo-qualified set. Source availability favors heritage and religious sites. The category distribution and state counts are in validation-summary.json. Names, coordinates and source facts should still be reviewed when errors are reported.


## Integration quality correction

The integrated selection was rebuilt to exclude required-attribution images with missing machine-readable author information and obvious maps, diagrams, flags, logos, drawings and paintings identified in image categories. This replaced 140 original reference identities with other source-qualified candidates while retaining exactly 2,500 distinct places. The corrected CSV/JSON and summary in this folder are the live source files. Source-derived references still require case-by-case review; these automated filters do not certify every photographic subject or site entrance. An Original Image URL column was added for a source-preserving fallback when thumbnail service requests fail.

The app's budget and score adaptation is described in the project README; the reference CSV itself continues to mark budgets/crowd/season as unsourced. Photo-cache availability is used only as an otherwise-equal ranking tie-break and to choose initial browse-gallery cards. The entire catalog remains searchable regardless of cache state.
