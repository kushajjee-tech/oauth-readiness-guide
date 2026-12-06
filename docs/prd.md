# **MVP REQUIREMENTS — OAuth Integration Readiness Guide**

**Product:** APM Integrations  
**Version:** V1 — Take-home MVP  
**Estimated build time:** 6–8 hours

## **1\. Core Problem & Objective**

Developers building AI agents need to connect third-party applications through OAuth. Before enabling user connections, they often need to register their own OAuth application, configure permissions, satisfy provider requirements, and sometimes obtain approval.

Today, this process is fragmented across documentation, developer dashboards, and support channels.

Developers struggle to understand:

* What steps are involved in setting up an OAuth application?  
* How much time and engineering effort will it take?  
* Does the provider require an approval or verification process?  
* What can an AI agent handle, and what requires human intervention?

**Objective:** Build a searchable OAuth readiness guide that helps developers assess setup complexity, follow actionable instructions, anticipate blockers, and understand the next steps.

The product should also allow developers to request guides for applications outside the existing library through an AI research agent.

## **2\. Target User**

**Primary persona: AI Agent Developer / Integration Engineer**

A developer building an AI agent or SaaS product that needs to connect users' third-party applications.

**Primary pain point:** They don't know what it takes to make an OAuth integration production-ready before investing engineering time.

## **3\. Core User Journey & Flow**

### **Journey A: Find an existing OAuth guide**

1. Developer lands on the homepage.  
2. Sees a searchable directory of supported applications.  
3. Searches or selects an application.  
4. Opens its OAuth readiness guide.  
5. Reviews:  
   * Setup difficulty.  
   * Estimated completion time.  
   * Provider approval requirements and waiting time.  
   * Prerequisites.  
   * Step-by-step setup instructions.  
   * Potential blockers.  
6. Follows the instructions and understands what to do next.  
7. Copies or shares the guide with their team.

### **Journey B: Generate a guide for an unfamiliar application**

1. Developer searches for an application.  
2. If no existing guide is available, they see an option to generate one.  
3. Enters the application name or website.  
4. Clicks "Generate Guide".  
5. AI research agent investigates:  
   * Official developer documentation.  
   * OAuth registration requirements.  
   * Required scopes and permissions.  
   * Approval and verification processes.  
   * Relevant setup documentation.  
6. Agent produces a structured OAuth readiness guide.  
7. Developer reviews the findings, sources, uncertainties, and agent limitations.  
8. Developer can share the generated guide through a unique URL.

**Important:** The agent should investigate and generate guidance, not pretend to have completed provider registration or approval.

## **4\. Expected Outcome & Success Criteria**

A developer should be able to answer three questions after using the product:

1. **What am I getting into?** Understand the complexity, time, effort, and approval requirements.  
2. **What do I need to do?** Follow a clear sequence of setup instructions.  
3. **What can the agent do for me?** Understand what was investigated, verified, and what requires manual intervention.

MVP success:

* A developer can find and understand a curated OAuth guide.  
* A developer can submit an unfamiliar application and receive a structured guide.  
* Every generated guide distinguishes verified information from assumptions and unknowns.  
* Guides can be shared through a URL.

## **5\. MVP Scope**

### **P0 — Must Have**

**A. Homepage / Application Directory**

* Display a small library of 3 curated applications.  
* Search applications by name.  
* Display application name, logo/icon, and short description.  
* Clearly distinguish existing guides from applications requiring live generation.  
* Provide an input to submit an application name or website.

**B. OAuth Guide Detail Page**

Every guide must follow the same structure:

| Section | Information required |
| ----- | ----- |
| Readiness Overview | Difficulty: Easy / Medium / Hard |
| Time Estimate | Active setup time and external approval/waiting time separately |
| Prerequisites | Accounts, developer access, business verification, etc. |
| Setup Steps | Numbered, actionable instructions |
| Permissions & Scopes | Required OAuth scopes and relevant considerations |
| Approval Requirements | Whether provider review is needed and what triggers it |
| Potential Blockers | Common rejection reasons, restrictions, and dependencies |
| Next Action | The immediate action the developer should take |
| Agent Assessment | What was researched, tested, verified, and remains uncertain |
| Sources | Links to official documentation supporting the guidance |

Time estimates must distinguish between documented timelines and estimates inferred by the agent.

**C. Live AI Guide Generation**

* Accept application name or website.  
* Trigger an AI research workflow.  
* Investigate official documentation and relevant provider sources.  
* Extract OAuth setup requirements.  
* Generate the guide using the same structure as curated guides.  
* Include source links and evidence confidence.  
* Clearly flag information that could not be verified.  
* Display loading and failure states.  
* Allow the user to retry failed generation.

**D. Shareable Guides**

* Generate a unique URL for every guide.  
* Anyone with the URL can view the guide without authentication.  
* Generated guide content should remain available after the original session.  
* Include a copy-link action with clear success feedback.

**E. UX Quality**

* Clean, developer-focused interface.  
* Strong visual hierarchy between readiness overview and detailed instructions.  
* Clear badges for difficulty and approval requirements.  
* Numbered setup steps with readable formatting.  
* Loading, empty, error, and success states.  
* Responsive layout.  
* Source links should be accessible and distinguishable from instructions.

### **Curated Application Selection**

Use three applications that demonstrate different OAuth setup challenges:

1. **Slack:** Standard OAuth application creation, scopes, redirect URLs, and installation considerations.  
2. **Google Drive:** OAuth consent configuration, scopes, testing users, and potential verification requirements.  
3. **HubSpot:** Developer application configuration, OAuth scopes, and authorization considerations.

These are representative examples, not claims that every setup requires provider approval. Document the actual requirements for each provider based on its official documentation.

## **6\. Out of Scope — Explicitly Not Building in V1**

Do NOT implement:

* All 100 application guides.  
* Actual OAuth application registration on behalf of developers.  
* Automated submission of provider approval requests.  
* OAuth authentication or user account connection.  
* Credential management or token storage.  
* Automated provider email communication.  
* Human-in-the-loop approval workflows.  
* User accounts, login, or role-based access control.  
* Team collaboration, comments, or guide editing.  
* Guide version history.  
* Ratings, reviews, or community contributions.  
* Complex agent orchestration or multi-agent architecture.  
* Background monitoring of provider policy changes.  
* Analytics dashboards or admin panels.  
* Custom web scraping infrastructure.  
* PDF export or advanced reporting.

**Scope principle:** The agent researches and guides. The developer executes provider-specific actions that require their credentials, identity, or approval.

## **7\. Acceptance Criteria**

### **A. Application Directory**

* Homepage displays three curated applications.  
* Search returns matching applications.  
* Selecting an application opens its corresponding guide.  
* Searching for an unavailable application provides a clear option to generate a guide.  
* Empty search results do not leave the user at a dead end.

### **B. OAuth Guide**

* Every curated guide contains all required sections.  
* Difficulty and time estimates are visible without excessive scrolling.  
* Setup steps are sequential and actionable.  
* Active setup time is separated from external waiting time.  
* Approval requirements are clearly explained.  
* Unverified information is explicitly labelled.  
* Source links open the relevant documentation.

### **C. AI Guide Generation**

* User can submit an application name or website.  
* The agent investigates the submitted application.  
* The generated result follows the standard guide structure.  
* Findings include source URLs.  
* The agent distinguishes verified facts, estimates, and unknowns.  
* The UI communicates generation progress.  
* Invalid inputs and research failures produce understandable error messages.  
* User can retry a failed generation.

### **D. Sharing**

* Every guide has a unique shareable URL.  
* The URL works in a separate browser session.  
* Generated guide content persists beyond the generation session.  
* Copy-link interaction provides confirmation.

### **E. Quality**

* No broken navigation or dead-end flows.  
* Loading, empty, error, and success states are handled.  
* Layout works on desktop and mobile.  
* No credentials or API secrets are exposed in the frontend.

## **8\. Dependencies & Assumptions**

### **Dependencies**

1. LLM API capable of structured output.  
2. Web search or research capability for investigating unfamiliar applications.  
3. Access to official provider documentation.  
4. Persistent storage for generated guides and shareable URLs.  
5. Hosting environment for deploying the application.

### **Explicit Assumptions**

| Assumption | Decision |
| ----- | ----- |
| Authentication | Not required; guides are publicly accessible |
| Curated guide storage | Static JSON or equivalent local seed data |
| Generated guide storage | Use the existing database; prefer an existing managed database over custom infrastructure |
| AI generation | Single research-and-synthesis workflow; no multi-agent architecture |
| Research sources | Prioritize official provider documentation |
| Time estimates | Label estimates separately from documented provider timelines |
| Shareability | Unique public URL for each generated guide |
| Agent execution | Research and document setup; no real provider registration or approval submission |
| Guide freshness | Generated guides represent findings at generation time, not continuously updated provider policies |

## **9\. Ambiguities & Missing Information**

These are unresolved product questions. Use the stated MVP decisions unless clarification materially changes implementation.

| Question | MVP Decision |
| ----- | ----- |
| What exactly constitutes a completed OAuth setup? | Define readiness as having the provider application configured and understanding any remaining approval requirements. |
| Should the agent actually attempt provider setup? | It should investigate public setup flows and attempt accessible, non-authenticated steps where practical. No credential submission or irreversible actions. |
| How reliable should time estimates be? | Provide ranges and label their evidence basis. Avoid false precision. |
| What if official documentation is incomplete? | Surface missing information and uncertainty rather than inventing answers. |
| What if the submitted application is not an OAuth provider? | Explain that OAuth support could not be established and provide the relevant findings. |
| How should generated guides be shared? | Persist the guide and expose it through a unique public URL. |
| Should guides be editable? | Not in V1. |

## **10\. Suggested Implementation Sequence**

Optimize for a working, demonstrable product within 6–8 hours.

| Priority | Task | Estimated Time |
| ----- | ----- | ----- |
| 1 | Set up application structure and homepage | 45 min |
| 2 | Create structured seed data for three OAuth guides | 60 min |
| 3 | Build reusable guide detail page | 75 min |
| 4 | Implement AI research and guide generation | 120 min |
| 5 | Add persistent storage and shareable URLs | 45 min |
| 6 | UX refinement, error states, and responsive layout | 45 min |
| 7 | Validate sample guides, fix issues, and write README | 30 min |
|  | **Total** | **7 hours** |

Prioritize a complete end-to-end journey over polishing individual sections prematurely.

## **11\. Final Definition of Done**

The MVP is complete when a developer can:

1. Open the application and discover existing OAuth guides.  
2. Select an application and understand its setup requirements.  
3. Submit an unfamiliar application.  
4. Watch the AI agent investigate and generate a structured guide.  
5. Understand which findings are verified and which remain uncertain.  
6. Share the generated guide through a working URL.

Additionally:

* Validate at least one sample guide against official provider documentation.  
* Document what was verified, corrected, and not verified.  
* Provide a README with setup instructions, architectural decisions, and known limitations.  
* Deploy a working application and provide its source repository.

**Final product principle:** A developer should leave with a clear next action, not just a collection of OAuth documentation links.

