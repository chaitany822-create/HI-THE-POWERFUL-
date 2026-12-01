# HI Knowledge Source Directory (`HI_SOURCE_DIRECTORY.md`)

**Source Registry Implementation:** `src/server/knowledgeVault/sourceRegistry.ts`  
**Live Machine Manifest:** `HI/MANIFESTS/source_registry.json` (`source_registry.json`) & `HI/MANIFESTS/training_permissions.json`

---

## 1. Source Categorization & Licence Governance

Every registered portal is classified under explicit licensing and `trainingPermitted` rules before any acquisition or training corpus ingestion occurs:
- **Open Educational & Scholarly Portals (`trainingPermitted: true`):** Only explicit permissive open licences (`CC-BY`, `CC-BY-SA`, `CC0`, `Public Domain`, `MIT`, `Apache-2.0`, `BSD`, `PSF`, `GPL` without `-NC`/`-ND`).
- **Restricted / Copyrighted / Non-Commercial Portals (`trainingPermitted: false`):** Strictly excluded from neural model weight updates; NCERT/Britannica/MIT OCW/Noba remain cataloged or reference-only per copyright/non-commercial rules.

---

## 2. Complete Registered Knowledge Sources (`35` Seed Portals + Search Connectors)

### A. Education & Open Textbooks
| Source ID | Resource Name | URL | Licence | Training Permitted | Retrieval Method |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `ncert_official` | NCERT Official Portal | `https://ncert.nic.in/` | Copyright NCERT (All Rights Reserved) | **No** | Catalog HTML (metadata only) |
| `ncert_textbook_portal` | NCERT Textbooks (Classes 1–12) | `https://ncert.nic.in/textbook.php` | Copyright NCERT | **No** | Catalog HTML (metadata only) |
| `epathshala_portal` | ePathshala & eResources | `https://epathshala.nic.in/topics.php` | CIET/NCERT Terms | **No** | Catalog HTML |
| `diksha_gov` | DIKSHA National Teacher Portal | `https://diksha.gov.in/` | Mixed Portal Terms | **No** | Catalog HTML |
| `ciet_ncert` | CIET-NCERT Digital Education | `https://ciet.ncert.gov.in/` | NCERT/CIET Terms | **No** | Catalog HTML |
| `nptel_swayam` | NPTEL & SWAYAM Engineering Lectures | `https://nptel.ac.in/` | CC-BY-SA / Portal Terms | **No** | Catalog HTML |
| `nroer_khan_swayam` | NROER, Khan Academy & SWAYAM Directory | `https://nroer.gov.in/` | Portal Terms | **No** | Catalog HTML |
| `openstax_books` | OpenStax Peer-Reviewed Textbooks | `https://openstax.org/` | CC-BY 4.0 | **Yes** | REST API / CMS |
| `wikibooks_en` | Wikibooks Open Textbooks | `https://en.wikibooks.org/` | CC-BY-SA 4.0 | **Yes** | MediaWiki Action API |
| `project_gutenberg` | Project Gutenberg Library | `https://www.gutenberg.org/` | Public Domain (US) | **Yes** | Gutendex / Plaintext UTF-8 |
| `open_textbook_library` | Open Textbook Library (UMN) | `https://open.umn.edu/opentextbooks` | CC-BY / CC-BY-SA (per title) | **Yes** | Catalog HTML (NC/ND filtered) |
| `mit_ocw` | MIT OpenCourseWare | `https://ocw.mit.edu/` | CC-BY-NC-SA 4.0 | **No** (Non-Commercial) | Catalog HTML |
| `open_book_publishers` | Open Book Publishers & OAPEN / DOAB | `https://www.openbookpublishers.com/` | CC-BY 4.0 | **Yes** | REST API |
| `noba_psychology` | Noba Project Psychology | `https://nobaproject.com/` | CC-BY-NC-SA 4.0 | **No** (Non-Commercial) | Catalog HTML |
| `oer_commons` | OER Commons | `https://www.oercommons.org/` | Mixed Creative Commons | **Yes** (CC-BY items) | Catalog HTML |

### B. Encyclopedic & Primary Heritage Portals
| Source ID | Resource Name | URL | Licence | Training Permitted | Retrieval Method |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `wikipedia_api` | Wikipedia (Multi-language MediaWiki API) | `https://en.wikipedia.org/` | CC-BY-SA 4.0 | **Yes** | MediaWiki Action API |
| `wikidata_sparql` | Wikidata & SPARQL Query Service | `https://query.wikidata.org/` | CC0 1.0 Public Domain | **Yes** | SPARQL JSON |
| `wikisource_wiktionary` | Wikisource & Wiktionary | `https://en.wikisource.org/` | CC-BY-SA 4.0 / Public Domain | **Yes** | MediaWiki Action API |
| `openlibrary_archive` | Open Library & Internet Archive API | `https://openlibrary.org/` | CC0 Metadata / Public Domain | **Yes** | REST API |
| `archive_bhl_libraries` | Internet Archive & BHL | `https://archive.org/` | Public Domain / CC0 / CC-BY | **Yes** | REST API |
| `britannica_check` | Encyclopaedia Britannica | `https://www.britannica.com/` | Proprietary Copyright | **No** | Robots/Licence Blocked |

### C. Peer-Reviewed Scientific Research, Programming, AI/ML & Government Open Data
| Source ID | Resource Name | URL | Licence | Training Permitted | Retrieval Method |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `arxiv_api` | arXiv e-Print API | `https://info.arxiv.org/help/api/` | arXiv Non-Exclusive / CC-BY | **Yes** | Atom REST API |
| `europepmc_oa` | Europe PMC Open Access Full-Text XML | `https://europepmc.org/` | CC-BY / CC0 (`isOpenAccess: Y`) | **Yes** | JATS XML REST API |
| `openalex_works` | OpenAlex Scholarly Index | `https://openalex.org/` | CC0 Metadata & Abstracts | **Yes** | REST API |
| `crossref_pubmed_semscho` | Crossref, PubMed & Semantic Scholar | `https://www.crossref.org/` | CC0 Bibliographic Data | **Yes** | REST API |
| `doaj_open_journals` | DOAJ Open Access Journals | `https://doaj.org/` | CC-BY / CC-BY-SA | **Yes** | Search API v3 |
| `plos_zenodo_core_figshare` | PLOS, Zenodo, CORE & Figshare | `https://zenodo.org/` | CC-BY 4.0 / CC0 | **Yes** | REST Open APIs |
| `python_official_docs` | Python 3 Official Documentation | `https://docs.python.org/3/` | PSF Zero-Clause BSD | **Yes** | Direct HTML/Text |
| `mdn_rust_go_docs` | MDN, Rust Book & Go Docs | `https://developer.mozilla.org/` | CC-BY-SA / MIT / BSD | **Yes** | Direct HTML/Markdown |
| `github_open_docs` | GitHub Open-Source AI/ML & Tech Docs | `https://docs.github.com/en/rest` | BSD-3 / Apache-2.0 / MIT | **Yes** | GitHub REST (`spdx_id` checked) |
| `stackexchange_api` | Stack Exchange Public Q&A API | `https://api.stackexchange.com/` | CC-BY-SA 4.0 | **Yes** | REST API 2.3 |
| `ai_ml_frameworks_docs` | PyTorch, TF, JAX, SciPy, SymPy, ONNX Docs | `https://pytorch.org/docs/stable/` | BSD-3 / Apache-2.0 / MIT | **Yes** | Direct Docs |
| `quantum_sdk_docs` | Qiskit, Cirq, CUDA-Q, PennyLane Docs | `https://quantum.cloud.ibm.com/docs` | Apache-2.0 | **Yes** | Direct Docs |
| `systems_cpp_java_git_gnu` | ISO C++, Java, Go, Git SCM & GNU | `https://git-scm.com/doc` | GPL / MIT / BSD / CC-BY | **Yes** | Direct Docs |
| `gov_intl_open_data` | NASA, World Bank, WHO, UNESCO, FAO, data.gov.in, EU Open Data | `https://api.worldbank.org/v2/` | CC-BY 4.0 / US Gov PD | **Yes** | Official JSON Feeds |

Live per-source discovery counts, HTTP status codes, and byte totals are maintained dynamically in `HI/MANIFESTS/source_registry.json`.
