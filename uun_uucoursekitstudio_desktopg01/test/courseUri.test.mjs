import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCourseUri, formatCourseUri } from "../src/main/courseUri.mjs";

const AWID = "3400c0227592a9bf2365ba36907f22e3";
const BID = "685d114817a7e80214fa12d1";

test("parses home and courseMenu routes with bid", () => {
  for (const route of ["home", "courseMenu"]) {
    const r = parseCourseUri(`https://uuapp.plus4u.net/uu-coursekit-maing02/${AWID}/${route}?bid=${BID}`);
    assert.deepEqual(r, {
      gateway: "https://uuapp.plus4u.net",
      awid: AWID,
      baseUri: `https://uuapp.plus4u.net/uu-coursekit-maing02/${AWID}`,
      route,
      bid: BID,
    });
  }
});

test("an awid with the territory before it", () => {
  const awid = `78462435-${AWID}`;
  const r = parseCourseUri(`https://uuapp.plus4u.net/uu-coursekit-maing02/${awid}/courseMenu?bid=${BID}`);
  assert.equal(r.awid, awid);
  assert.equal(r.baseUri, `https://uuapp.plus4u.net/uu-coursekit-maing02/${awid}`);
  assert.throws(() => parseCourseUri(`https://uuapp.plus4u.net/uu-coursekit-maing02/x-${AWID}/home`));
});

test("the branch page with ?id=", () => {
  const r = parseCourseUri(`https://uuapp.plus4u.net/uu-coursekit-maing02/09b38230c8dd380271bf8d958e1d8daa/branch?id=69df9feb12bffa3fed7b6d78`);
  assert.equal(r.awid, "09b38230c8dd380271bf8d958e1d8daa");
  assert.equal(r.route, "branch");
  assert.equal(r.bid, "69df9feb12bffa3fed7b6d78");
  assert.equal(parseCourseUri(`https://uuapp.plus4u.net/uu-coursekit-maing02/${AWID}/home?id=${BID}`).bid, null);
  assert.throws(() => parseCourseUri(`https://uuapp.plus4u.net/uu-coursekit-maing02/${AWID}/branch?id=xyz`));
});

test("bid is optional (master branch)", () => {
  assert.equal(parseCourseUri(`https://uuapp.plus4u.net/uu-coursekit-maing02/${AWID}`).bid, null);
});

test("rejects other products and bad ids", () => {
  assert.throws(() => parseCourseUri("https://uuapp.plus4u.net/uu-bookkit-maing01/16dfe4bee7ab47278844623c16842cc1/"));
  assert.throws(() => parseCourseUri(`https://uuapp.plus4u.net/uu-coursekit-maing02/${AWID}/home?bid=xyz`));
  assert.throws(() => parseCourseUri("not a url"));
});

test("format round-trips", () => {
  const r = parseCourseUri(formatCourseUri({ baseUri: `https://uuapp.plus4u.net/uu-coursekit-maing02/${AWID}`, bid: BID }));
  assert.equal(r.bid, BID);
  assert.equal(r.route, "home");
});
