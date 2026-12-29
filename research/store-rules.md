# What Apple and Google require of an app that is mostly a website

Research for [#615](https://github.com/hoaj/hvaskerder/issues/615), on the map [#614](https://github.com/hoaj/hvaskerder/issues/614). Read 2026-12-29 from the sources linked at each point. **Uncertain** marks what the sources do not settle.

## 1. Apple: minimum functionality (guideline 4.2)

What the rule says ([App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/#minimum-functionality)):

- 4.2: "Your app should include features, content, and UI that elevate it beyond a repackaged website. If your app is not particularly useful, unique, or 'app-like,' it doesn't belong on the App Store."
- 4.2.2: "Other than catalogs, apps shouldn't primarily be marketing materials, advertisements, web clippings, content aggregators, or a collection of links." (hvaskerder is an aggregator of events from other sites, but one with its own map, filters and pages, not a list of links. **Uncertain** how a reviewer reads it.)
- Apple's [App Review page](https://developer.apple.com/distribute/app-review/) on common issues: "Websites served in an iOS app, web content that is not formatted for iOS, and limited web interactions do not make a quality app." and "make the most of the features unique to iOS."

The standard rejection text, as developers have posted it ([forum thread 108931](https://developer.apple.com/forums/thread/108931)):

> Your app provides a limited user experience as it is not sufficiently different from a mobile browsing experience. ... Including iOS features such as push notifications, Core Location, and sharing do not provide a robust enough experience to be appropriate for the App Store. ... please revise your app to provide a more robust user experience by including additional native iOS functionality.

What has been enough: **Apple publishes no list, and no number of native features passes for sure.** The evidence:

- Push notifications, Core Location and the share sheet are named by Apple itself as **not enough on their own** (the text above).
- A Capacitor app with Core Location, reverse geocoding in a Swift plugin, clipboard, share sheet and Apple Maps links was still rejected under 4.2 in January 2026; the reviewer said it was not different enough from web browsing ([forum thread 812889](https://developer.apple.com/forums/thread/812889), outcome not reported).
- Another app was rejected ten times under 4.2 in November 2025; App Review's answer was to book a one-to-one App Review consultation ("Meet with Apple") ([forum thread 806726](https://developer.apple.com/forums/thread/806726)).
- What reviewers and forum answers point at is the whole experience: the app should not look or feel like a site (no web navbars, footers, cookie banners, links that leave the app), it should feel native, and the review notes should say in plain words what the app does that the website does not (guideline 2.3.1(a) asks for specific Notes for Review). This is third-party advice, not an Apple rule (**uncertain** how much each part counts).

For hvaskerder the strongest material is what the page already is: a full-screen map with its own UI, not a document. Native things that fit it and are commonly cited as adding to an app's case (none is a guarantee): the app working offline with the last days kept on the phone, the user's location on the map (permission prompt with a purpose string), a Home Screen widget ("what's on tonight"), notifications for saved events or a city, saving events to the Calendar, haptics and native share. Apple has explicitly ruled out push + location + share *alone*.

## 2. Apple: carrying the page in the app versus loading it from the website

- Guideline 2.5.2: apps "should be self-contained in their bundles ... nor may they download, install, or execute code which introduces or changes features or functionality of the app" ([guidelines](https://developer.apple.com/app-store/review/guidelines/#software-requirements)).
- The [Developer Program License Agreement](https://developer.apple.com/support/terms/apple-developer-program-license-agreement/), 3.3.1(B): "Interpreted code may be downloaded to an Application but only so long as such code: (a) does not change the primary purpose of the Application by providing features or functionality that are inconsistent with the intended and advertised purpose of the Application (b) does not bypass signing, sandbox, or other security features of the OS; and (c) ... does not create a store or storefront for other Applications." So updating the bundled JavaScript over the air (live updates) is allowed within these limits; a new feature that changes what the app is still needs review.
- Guideline 2.5.6: web content must use WebKit (Capacitor does).
- Capacitor's own docs on `server.url` (loading a remote URL in the WebView): "This is intended for use with live-reload servers. **This is not intended for use in production.**" The same warning is on `server.allowNavigation` ([Capacitor config](https://capacitorjs.com/docs/config)).
- An app that is the live website in a WebView is the plain case of "a repackaged website" in 4.2. Apple does not forbid it in words; it is the case the rejection text describes. Bundling the page and fetching only data (`/api/days/...`) from the server is the usual Capacitor setup.

## 3. Google Play

### Rules for an app that is a WebView

- Spam policy: "We don't allow apps whose primary purpose is to drive affiliate traffic to a website or provide a webview of a website without permission from the website owner or administrator." ([Spam](https://support.google.com/googleplay/android-developer/answer/9899034)). The website is ours, so this does not bite.
- Limited functionality: "We do not allow apps that only have limited functionality and content", examples "Apps that are static without app-specific functionalities, for example, text only or PDF file apps" ([Functionality, Content, and User Experience](https://support.google.com/googleplay/android-developer/answer/14983486)).
- Google's blog on common violations: webview-only apps "are considered webview spam, and are removed from Play"; "consider what users can do or do better with the app than in a web experience" ([Android Developers Blog, Oct 2020](https://android-developers.googleblog.com/2020/10/developer-tips-and-guides-common-policy.html)).
- In practice Google is the lower bar of the two: the concern is a wrapped site with nothing app-specific. An interactive map with filters is app-specific.

### The closed test for new personal accounts

From [App testing requirements for new personal developer accounts](https://support.google.com/googleplay/android-developer/answer/14151465):

- Applies to **personal** accounts created after **13 November 2023**. The page speaks only of personal accounts; organisation accounts are not named in it (Google's [announcement](https://android-developers.googleblog.com/2023/11/ensuring-high-quality-apps-on-google-play.html) also scopes it to personal accounts).
- Before production: a **closed test** with **at least 12 testers** who have been **opted in continuously for at least the last 14 days**. Testers who opt out before 14 days do not count; days do not carry over if someone leaves and rejoins. Internal testing does not count.
- Then you apply for production access: questions about the closed test (how testers were recruited, whether they used the features, feedback and how it was gathered), the app (audience, value, expected installs in the first year) and readiness (what changed after the test). Review "usually takes seven days or less". Google may ask for more testing if engagement was too low.
- The numbers are still 12 and 14 on the page today (12 came in when it was lowered from 20). Third-party blogs claim stricter engagement checks in 2026; Google's page only says it may ask for more testing (**uncertain**).
- Testers need Google accounts and join by email list or Google Group, then install from Play.

Also for a new personal account: verify access to a **real Android device** (Android 10+, not rooted, no emulator) with the Play Console app before publishing ([Device verification](https://support.google.com/googleplay/android-developer/answer/14316361)), and identity verification ([Verify your developer identity](https://support.google.com/googleplay/android-developer/answer/10841920)).

Technical floor: new apps and updates must target **Android 16 (API 36)** since 31 August 2026 ([Target API level](https://support.google.com/googleplay/android-developer/answer/11926878)).

## 4. Personal versus organisation account

### Apple ([Enroll](https://developer.apple.com/programs/enroll/), [D-U-N-S](https://developer.apple.com/help/account/membership/D-U-N-S/))

| | Individual | Organisation |
| --- | --- | --- |
| Who | "an individual or sole proprietor/single person business" | "a legal entity that can enter into contracts with Apple. We do not accept DBAs, fictitious business names, trade names, or branches." |
| Seller on the App Store | "Your name will be displayed as the seller name" (legal name) | the organisation's name |
| Needs | Apple Account with two-factor authentication, of age | D-U-N-S registered to the legal entity; legal authority to bind it; work email on the organisation's domain; a public, working website on that domain |
| D-U-N-S | not needed | free from Dun & Bradstreet, up to 5 business days plus 2 for Apple |

- A Danish **enkeltmandsvirksomhed** (sole proprietorship with a CVR) is not accepted as an organisation: Apple's D-U-N-S page says a business listed as a sole proprietorship should enrol as an individual. An organisation account needs a company such as an ApS (the page names "a corporation, limited partnership, or limited liability company").
- A CVR number itself is not asked for by Apple; the D-U-N-S is how Apple checks the legal entity (D&B may ask for registration documents).

### Google ([Choose a developer account type](https://support.google.com/googleplay/android-developer/answer/13634885), [Required information](https://support.google.com/googleplay/android-developer/answer/13628312))

| | Personal | Organisation |
| --- | --- | --- |
| Who | "a student, hobbyist, or amateur developer" | "an organization or business" |
| Shown on Google Play | legal name, country (from the legal address), developer email; full address only if you monetise on Play; phone only with trader status | legal name, D-U-N-S number, legal address, developer email, developer phone |
| Needs | identity verification, real Android device, the 12-tester closed test | D-U-N-S number (free), organisation phone and website |

Google does not say on these pages whether a Danish enkeltmandsvirksomhed may hold an organisation account (**uncertain**; the D-U-N-S is the gate, not the legal form).

### EU trader status (Digital Services Act), both stores

Both stores make every developer declare **trader** or **non-trader**.

- Apple ([DSA trader requirements](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/)): a trader's contact details are shown on the product page in the EU. For an individual trader: **address or P.O. box, phone and email**, verified. For an organisation: the D-U-N-S address plus phone and email. A non-trader gives no contact details; EU customers are told that consumer-protection rights do not apply. Apps without a declared status were removed from the EU App Store in February 2025 ([Apple news](https://developer.apple.com/news/?id=einwn76m)).
- Google ([Trader status](https://support.google.com/googleplay/android-developer/answer/17594752)): existing accounts must declare by **1 February 2027**, new accounts at sign-up. From **1 March 2027** a trader's contact details are shown (an individual trader must give a phone number, and **phone and address are displayed**), and the trader's name replaces Google under "Offered by" in the EEA and UK. Non-traders: consumers are told consumer-protection rights do not apply.
- Who is a trader: both say it is the developer's own assessment, not legal advice. Apple: "if you're a hobbyist and you developed your app with no intention of commercializing it, you may not be considered a trader", but "if you have a legal status associated with a business activity, that would suggest you may be a trader". Google: acting for a personal hobby or non-commercial purpose means you are "unlikely to be a trader"; paid apps, in-app purchases and ads are its examples of profit-seeking. A free app with no ads, published by a private person, fits the non-trader description in both; published by a company it probably does not (**uncertain**, it is a legal judgement).

So the seller question in short: a personal account shows the user's legal name as seller in both stores; an address is published only if declared a trader (Apple: individual trader's address; Google: from March 2027). An organisation needs a real company and a D-U-N-S, is likely a trader, and then shows the company's address, phone and email.

## 5. Privacy: App Store privacy labels and Play data safety

Both stores require a **privacy policy URL** in the store listing and **a link inside the app**, also for an app that collects nothing (Apple 5.1.1(i), [guidelines](https://developer.apple.com/app-store/review/guidelines/#privacy); Google [User Data](https://support.google.com/googleplay/android-developer/answer/10144311), [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469): "Even developers with apps that do not collect any user data must complete this form and provide a link to their privacy policy").

Definitions:

- Apple ([App privacy details](https://developer.apple.com/app-store/app-privacy-details/)): "'Collect' refers to transmitting data off the device in a way that allows you and/or your third-party partners to access it for a period longer than what is necessary to service the transmitted request in real time." Data "processed only on device is not 'collected'". The label covers third-party partners whose code is in the app, and: "Your app has web views. Data collected via web traffic must be declared, unless you are enabling the user to navigate the open web."
- Google: collection is data sent off the device; it "includes user data collected from a webview which has been opened from your app, if your app is in control of the code/behavior". Data processed ephemerally (only in memory) is still answered in the form but not shown. Approximate location "inferred, such as via IP address ... must be disclosed"; "Fraud prevention, security, and compliance" is one of the purposes to pick.

What the page sends today (checked in `server/web` and `server/src` at `0e137d4`):

| Flow | Data | Stored by | Likely answer |
| --- | --- | --- | --- |
| Requests to our server | IP, path, status in the JSON request log (`server/src/app.ts`) | us, in Railway's logs | Apple: arguably collected, as logs outlive the request; no Apple data type is "IP address" as such, closest is Diagnostics / Other (**uncertain**). Google: IP is declared if used for location; it is not here. |
| Cloudflare Web Analytics beacon (cookieless counter) | page views, referrer, user agent; country derived from IP | Cloudflare | Apple: Usage Data / Product Interaction, purpose Analytics, not linked to the user, not tracking. Google: App activity / App interactions, Analytics; approximate location if the country counts (**uncertain**). Could also be left out of the app. |
| Cloudflare Turnstile (only when `/api/days` is challenged) | IP, TLS fingerprint, user agent, sitekey and origin ([Turnstile privacy addendum](https://www.cloudflare.com/turnstile-privacy-policy/)); Cloudflare is processor for bot detection and controller for improving it | Cloudflare | Apple: purpose App Functionality ("prevent fraud, implement security measures"), not linked, not tracking; data type Device ID or Other Diagnostic Data (**uncertain**). Google: Device or other IDs, purpose Fraud prevention and security (**uncertain**). Turnstile may also not fire in a WebView the same way (separate question). |
| "Vis hvor jeg er" (MapLibre GeolocateControl) | precise location | the phone only; not sent | Not collected in either store. Needs the iOS location purpose string and Android location permission. |
| Theme and language | `localStorage` | the phone only | Not collected. |

So "Data Not Collected" (Apple) and "No data collected" (Google) are probably **not** quite right while the beacon, Turnstile and IP logs are in the app; the honest label is a short one: data not linked to the user, used for analytics and app functionality/security, no tracking. Removing the analytics beacon from the app and not logging IPs would bring it close to "not collected" (**uncertain** for Turnstile, whose signals Cloudflare keeps).

## 6. Costs

| Item | Cost | Source |
| --- | --- | --- |
| Apple Developer Program | **99 USD a year** ("Prices may vary by region and are listed in local currency during the enrollment process") | [Enroll](https://developer.apple.com/programs/enroll/) |
| Google Play Console | **25 USD once**, not refunded if the details given are invalid | [Get started with Play Console](https://support.google.com/googleplay/android-developer/answer/6112435) |
| D-U-N-S number | free | [Apple D-U-N-S](https://developer.apple.com/help/account/membership/D-U-N-S/), [Google](https://support.google.com/googleplay/android-developer/answer/13634885) |
| A Mac | needed: uploads must be built with Xcode 26 and the iOS 26 SDK since 28 April 2026 | [Apple upcoming requirements](https://developer.apple.com/news/upcoming-requirements/?id=02032026a) |
| A physical Android phone (Android 10+) | needed once for device verification of a personal Play account | [Device verification](https://support.google.com/googleplay/android-developer/answer/14316361) |
| A company (ApS) | only for an organisation account in Apple's store; its cost not researched here | |

App Review times: "at least 50% of submissions in less than 24 hours and 90% in less than 48 hours" ([App Review](https://developer.apple.com/distribute/app-review/)); Google's production-access review "usually takes seven days or less".
