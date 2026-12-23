# India: 2,500 real destination references

Created for the Hidden Gem travel project on 4 November 2026.

## What changed

This replaces the idea of making 5,000 entries by adding route-name endings to 90 places. The export contains 2,500 distinct Wikidata place identities and 2,500 distinct normalized names. No invented destination, duplicated route suffix, random location or count-padding row was added.

This is a source-backed reference dataset, not a claim that every place was independently visited or that its source statements are error-free. It is not yet the app's complete recommendation-input dataset: budget, crowd and season figures require separate sourcing or an explicitly documented estimation model.

## Contents

- India_2500_Real_Destinations.csv: UTF-8 with BOM, suitable for Excel and Python.
- India_2500_Real_Destinations.json: the same records for programmatic inspection.
- validation-summary.json: counts and validation outcomes.
- SOURCE-NOTES.md: provenance, selection, licenses and remaining limitations.
- source-queries/: reproducible SPARQL query snapshots used to retrieve candidates.
- sources/india-adm1-metadata.json: exact administrative-boundary source metadata.
- checksums-sha256.json: file checksums.

## Validated properties

- 2,500 source IDs, names, five-decimal coordinate pairs and linked image filenames are distinct.
- Every record has a Wikidata entity URL, finite coordinates in the India collection bounds, and a spatial state assignment.
- Every image reference was returned by Wikimedia Commons imageinfo, with a file-description page, attribution information and an eligible open/public-domain license.
- Image metadata reports a minimum original size of 400 x 250 pixels. Files are linked, not all bundled or downloaded. External image availability and photographic identity were not individually certified by a human.
- Source retrieval required country=India and membership in a tourism-relevant place class. Records outside the downloaded India state geometry or with conflicting known current Wikidata state ancestry were excluded.
- State/type buckets were sampled to improve geographic and thematic coverage. Names, source IDs, image files and coordinate duplicates were removed again before export.

## Important use instructions

Do not simply overwrite backend/HIDDEN GEM DATASET (1).csv with this reference CSV. Its schema deliberately omits unsupported budget and rating numbers. The existing recommendation backend expects additional columns and must be adapted before this becomes the live project dataset. The earlier audited project ZIP has not been changed by creating this export.

The original project UI, accounts, saved places and Community database have not been modified. This dataset is supplied for replacing the catalog correctly, with source-aware schema and photo integration as the next implementation stage.

Missing District cells mean that a district could not be established from the retrieved administrative ancestry; Administrative Area retains the available source label. They are not invented district names.

Reference coordinates may be a site/region centre rather than an entrance. They do not establish road access, current opening, public access, safety or seasonal suitability. Confirm those details through the official destination source before using the catalog as travel guidance.

## Licenses

Wikidata structured facts: CC0. Image files retain their separate Commons licenses; each row includes its license and source/author information. State assignments use geoBoundaries/DataMeet administrative geometry, whose supplied metadata identifies CC BY 2.5 India. Credit all applicable sources when publishing or adapting the dataset. See SOURCE-NOTES.md.


## Live integration
This folder is included in the runnable integrated project. The root README and catalog_data.py describe the explicitly labeled budget/visibility adaptation. The live selection has received the additional media-quality correction documented in SOURCE-NOTES.md. Its 2,500 records need not be byte-identical to the earlier standalone reference export.
