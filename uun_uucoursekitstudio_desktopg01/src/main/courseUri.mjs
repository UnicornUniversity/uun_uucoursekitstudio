// Parses a uuCourseKit g02 address such as
//   https://uuapp.plus4u.net/uu-coursekit-maing02/<awid>/home?bid=<branchId>
//   https://uuapp.plus4u.net/uu-coursekit-maing02/<awid>/branch?id=<branchId>
// into { baseUri, gateway, awid, route, bid }.
const PRODUCT = "uu-coursekit-maing02";
// the awid may carry the territory before it: `78462435-a9265f297b4c4b17a18db8a4bdb26034`
const AWID_RE = /^(?:\d+-)?[0-9a-f]{32}$/i;
const BID_RE = /^[0-9a-f]{24}$/i;

export function parseCourseUri(input) {
  let url;
  try {
    url = new URL(String(input).trim());
  } catch {
    throw new Error("Not a valid URL.");
  }
  const parts = url.pathname.split("/").filter(Boolean);
  const i = parts.indexOf(PRODUCT);
  if (i < 0) throw new Error(`The address is not a ${PRODUCT} course.`);
  const awid = parts[i + 1];
  if (!awid || !AWID_RE.test(awid)) throw new Error("The address has no valid course awid.");
  const route = parts[i + 2] || null;
  // the branch page of uuCourseKit carries the branch id as ?id=
  const bid = url.searchParams.get("bid") ?? (route === "branch" ? url.searchParams.get("id") : null);
  if (bid != null && !BID_RE.test(bid)) throw new Error("The bid parameter is not a valid branch id.");
  return {
    gateway: url.origin,
    awid,
    baseUri: `${url.origin}/${PRODUCT}/${awid}`,
    route,
    bid: bid || null,
  };
}

export function formatCourseUri({ baseUri, bid, route = "home" }) {
  const u = new URL(`${baseUri}/${route}`);
  if (bid) u.searchParams.set("bid", bid);
  return u.toString();
}
