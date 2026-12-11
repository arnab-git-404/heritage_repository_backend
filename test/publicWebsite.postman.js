pm.test("Archive endpoint returns a paginated collection", () => {
  pm.response.to.have.status(200);
  const body = pm.response.json();
  pm.expect(body.items).to.be.an("array");
  pm.expect(body.total).to.be.a("number");
  pm.expect(body.totalPages).to.be.a("number");
  pm.expect(body.limit).to.eql(12);
  pm.expect(body.items.length).to.be.at.most(12);
});
pm.test(
  "Public collection omits private consent and contributor details",
  () => {
    for (const item of pm.response.json().items) {
      pm.expect(item.userId || {}).not.to.have.property("email");
      pm.expect(item.consent || {}).not.to.have.property("fileUrl");
      pm.expect(item.consent || {}).not.to.have.property("digitalSignature");
      pm.expect(item).not.to.have.property("verificationDocUrl");
      if (item.accessTier.toLowerCase() !== "public") {
        pm.expect(item).not.to.have.property("contentUrl");
        pm.expect(item).not.to.have.property("translationFileUrl");
      }
    }
  },
);
