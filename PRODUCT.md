# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Since December 2026 BUYT sells one product, the **ganzenbitterbal**, to **business customers only** (b2b): horeca, caterers and events in Amsterdam. They request a box through the form on the home page (`/#bestellen`); BUYT confirms, sends an invoice and delivers. Consumers cannot order online. Since 10 Dec 2026 (owner's decision) private persons can request a larger order for a party, borrel or other occasion through the separate page `/particulier`, linked from the FAQ ("Kan ik als particulier bestellen?"); it lands in the admin under "Particuliere aanvragen" and BUYT looks at what is possible. All other business wording on the site stays as it is.

## Product Purpose

BUYT brings the goose back on the plate. In the Netherlands more than 330,000 geese are killed each year (shooting and moult capture) and most of the meat is never used. BUYT makes wild, Dutch goose popular through the ganzenbitterbal, with campaigns, dinners and chefs. The website has to win business customers for it.

Success: horeca requests a box, in as few clicks as possible, and goose becomes as normal a choice as chicken or beef.

## Positioning

Wild goose from Dutch soil that would otherwise be thrown away: "van polder naar bord". A neighbouring meat brand cannot truthfully claim this origin and this mission.

## Operating Context

- Company: BUYT, based in Amsterdam, Netherlands.
- Site is static HTML/CSS/JS in a GitHub repository, served by a Cloudflare Worker (eetbuyt.nl, branch `cloudflare-supabase`). No build step.
- Orders: every request goes through `/api/request` into Supabase (`business_requests`) and by mail: order requests to `orders@eetbuyt.nl`, partnership requests and contact questions to `zakelijk@eetbuyt.nl`. Order flow: request, one of the founders picks it up, BUYT confirms, invoice (sent manually from `orders@eetbuyt.nl`), delivery. The consumer checkout (Mollie, cart, time slots) has been removed from the site; its Worker code is dormant.
- Delivery: frozen, through TringTring, in Amsterdam (other cities by agreement). Lead time is not decided yet. Payment: invoice, 7 days (terms of 24 Nov 2026).
- Content, prices and imagery are still being defined by the owner; ChatGPT will be used to generate photos and product images.

## Capabilities and Constraints

Confirmed facts that may be stated on the site:

- More than 330,000 geese were killed in the Netherlands in 2022, by shooting and gassing during moult capture (ruivangst) (Dierenbescherming factsheet, Feb 2024, p. 3). On the site the word is "gedood", never "geschoten" (owner's decision, 16 Nov 2026), and the phrasing is "elk jaar zo'n 330.000 wilde ganzen", not "meer dan" (owner's decision, 9 Dec 2026). No percentage for unused meat is confirmed: on the site use "een te groot deel" (owner's decision, 23 Oct 2026; earlier "het overgrote deel"). "~70%" is only an own calculation (see Onderzoek/Buyt-Bronnenoverzicht-Ganzencijfers.pdf); "95%" and "80%" must not be used.
- The meat is wild and from Dutch soil.
- Product (owner's concept ingredient list, 8 Dec 2026, `public/ingredientenlijst.html` is the source): "Wild ganzenvlees bitterbal", 25% goose meat. Box of 54 pieces of 30 g (1.62 kg), EAN 8721284441328. Store at -18 °C or colder (best before: see packaging). Deep fry at 180 °C: from frozen 4 to 5 minutes (max. 6), thawed 3 to 4 (max. 5). After thawing max. 2 days at max. 4 °C. Allergens: gluten (wheat), soy, celery. Ordered from 1 box. "May contain traces of" is still to be confirmed by the processor.
- BUYT provides the goose, the recipe and the story; a recognised bitterballen factory makes them. Never name the factory or the meat processor. Say BUYT's own role first.
- May contain shot (hagel); business customers must warn their guests (terms, article 9).
- Price on request: quote within 2 working days. No free box or discount on the site.
- The "ganzen met een betere bestemming" counter (set to 0 on 5 Oct 2026; fictive before) is hidden on the site since 16 Nov 2026 (`hidden` on `.stat--impact-count` in `index.html` and `verhaal.html`; the code stays). Owner's decision: show it only once the number is impactful. Later it will be filled automatically from BUYT's sales to horeca (one per goose).

Explicitly undecided (do not present as fact): prices, TringTring lead time, "may contain traces of" and the final version of the ingredient list, bitterbal photos and videos.

Terminology: Dutch throughout; "gans/ganzen", "ganzenbitterbal", "horeca"; the order button is always "Doos aanvragen" (owner's decision, 9 Dec 2026: it is a business request, not a webshop checkout; was "Doos bestellen").

## Brand Commitments

- Name and logo: BUYT with the archer figure; the logo is one colour, never several tints (`assets/logo-animatie.svg`, `assets/logo-still.svg`).
- The owner's brand board is the binding reference for palette and typefaces: `Inspiratie website/buyt-huisstijlvoorstel.html`.
- Tone: honest and positive about the origin. The goose being killed is stated factually where relevant, but the site shows no weapons, blood or hunting imagery.

## Evidence on Hand

- Logo and logo animation (SVG) from the owner.
- Brand board (HTML) with palette, typefaces and application rules.
- Owner's inspiration folder (screenshots) is planned.
- No real photography, product photos, testimonials, press or customer reviews yet. Illustrations in the site are temporary placeholders. Do not fabricate testimonials, sales figures or delivery promises.

## Product Principles

1. **Money first.** What earns money ("Doos aanvragen") sits as high as possible on the page, and ordering takes as few clicks as possible.
2. **Only state what is true.** Facts stay limited to the confirmed list; open decisions stay visibly open in the source, not on the page as invented claims.
3. **One route to order.** Every order button leads to the one form at `/#bestellen`; not by mail or WhatsApp.
4. **Honest and positive about origin.** Wild and Dutch, from bin to plate, without shock imagery.
5. **A draft that stays easy to change.** Content, prices and palette will change; keep them in one place so the owner can update them.

## Accessibility & Inclusion

No product-specific standard was set by the owner. The site has been built with WCAG AA contrast, keyboard access and reduced-motion support in mind (not yet formally audited); keep that as the baseline.
