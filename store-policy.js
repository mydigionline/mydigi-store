// Compact expandable product details. International delivery and returns are shown
// only for products explicitly classified as International Product in the catalogue.
(() => {
  "use strict";
  const WHATSAPP_URL = "https://wa.me/917894531197";
  const grid = document.getElementById("product-grid");
  if (!grid) return;

  function makeDetails(className, summaryText) {
    const details = document.createElement("details");
    details.className = className;
    const summary = document.createElement("summary");
    summary.textContent = summaryText;
    details.appendChild(summary);
    return details;
  }

  function enhanceCard(card) {
    const info = card.querySelector(".product-info");
    if (!info || info.dataset.policyEnhanced === "true") return;
    info.dataset.policyEnhanced = "true";

    const description = info.querySelector(".product-description");
    if (description) {
      const specs = makeDetails("store-disclosure product-specifications", "View product details & specifications");
      description.parentNode.insertBefore(specs, description);
      specs.appendChild(description);
    }

    if (card.dataset.productType !== "international") return;

    const policyIndicator = document.createElement("p");
    policyIndicator.className = "international-policy-indicator";
    policyIndicator.append("International product · ");
    const policyLink = document.createElement("a");
    policyLink.href = "international-shipping-policy.html";
    policyLink.textContent = "Check international shipping & import policy";
    policyIndicator.appendChild(policyLink);
    info.appendChild(policyIndicator);

    const delivery = makeDetails("store-disclosure", "International delivery information");
    const deliveryText = document.createElement("p");
    deliveryText.textContent = "Estimated delivery: 10–20 working days after order processing. This imported product is dispatched directly from our international partner warehouse. Tracking details are generally shared on WhatsApp within 3–5 working days after processing. These are estimates, not guaranteed dates; customs inspection, clearance, international logistics and local courier operations may cause delays. Import duties, GST, customs clearance and courier handling charges may be payable separately by the recipient. Read the International Products & Import Charges Policy for details.";
    delivery.appendChild(deliveryText);

    const returns = makeDetails("store-disclosure", "Return / refund policy");
    const intro = document.createElement("p");
    intro.textContent = "Returns are accepted only if the product arrives damaged, defective or different from what was ordered.";
    const evidence = document.createElement("p");
    evidence.textContent = "Please share a clear unboxing video and photos on WhatsApp within 48 hours of delivery so the issue can be reviewed.";
    const resolution = document.createElement("p");
    resolution.textContent = "After verification, MYDIGI will arrange a replacement or refund, as applicable.";
    const exclusions = document.createElement("p");
    exclusions.textContent = "Returns are not accepted for size issues, colour preference or change of mind.";
    const contact = document.createElement("p");
    contact.className = "policy-contact";
    contact.append("To report an issue, contact our helpline: ");
    const link = document.createElement("a");
    link.href = WHATSAPP_URL;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "+91 78945 31197 on WhatsApp";
    contact.appendChild(link);
    returns.append(intro, evidence, resolution, exclusions, contact);

    info.append(delivery, returns);
  }

  function enhanceAll() {
    grid.querySelectorAll(".product-card").forEach(enhanceCard);
  }

  enhanceAll();
  const observer = new MutationObserver(enhanceAll);
  observer.observe(grid, { childList: true, subtree: true });
})();
