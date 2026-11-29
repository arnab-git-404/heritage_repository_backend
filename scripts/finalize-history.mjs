import { readFileSync, writeFileSync } from 'node:fs';
function edit(name, transform) {
  const file = new URL('../' + name, import.meta.url);
  writeFileSync(file, transform(readFileSync(file, 'utf8').replaceAll('\r\n', '\n')));
}
edit('routes/submissions.js', text => {
  text = "import { submissionView } from '../services/submissionView.js';\n" + text;
  const start = text.indexOf('    // For each submission, fetch amendment status');
  const end = text.indexOf('    res.json(submissionsWithStatus);', start);
  text = text.slice(0, start) + '    const submissionsWithStatus = await Promise.all(submissions.map(submissionView));\n\n' + text.slice(end);
  return text.replace('    res.json(submission);', '    res.json(await submissionView(submission));');
});
edit('routes/admin.js', text => {
  text = "import { deleteSubmissionPreservingHistory } from '../services/historyMaintenance.js';\n" + text;
  text = text.replace("return res.status(error.status || (error.name === 'VersionError' ? 409 : 500)).json({", 'return res.status(500).json({');
  let start = text.indexOf('    if (submission.status !== "pending") {');
  let end = text.indexOf('    const reviewed = await reviewSubmission', start);
  text = text.slice(0, start) + text.slice(end);
  start = text.indexOf("    if (amendment.status !== 'pending') {");
  end = text.indexOf('    const userEmail', start);
  text = text.slice(0, start) + text.slice(end);
  start = text.indexOf('    // Delete files from Cloudinary');
  end = text.indexOf('    // Send deletion email', start);
  text = text.slice(0, start) + '    await deleteSubmissionPreservingHistory(submission._id);\n\n' + text.slice(end);
  start = text.indexOf('    // Delete from approved content if exists');
  end = text.indexOf('    res.json({ message: "Submission deleted successfully" });', start);
  text = text.slice(0, start) + text.slice(end);
  start = text.indexOf('    for (const submission of submissions) {', text.indexOf('// ===== Delete User ====='));
  end = text.indexOf('    await UserDetails.findOneAndDelete', start);
  text = text.slice(0, start) + '    for (const submission of submissions) {\n      await deleteSubmissionPreservingHistory(submission._id);\n    }\n\n' + text.slice(end);
  text = text.replace('msg: "Failed to update status"', 'msg: error.status ? error.message : "Failed to update status"');
  text = text.replace("msg: 'Failed to review amendment',", "msg: error.status ? error.message : 'Failed to review amendment',");
  return text;
});
edit('routes/auth.js', text => {
  text = "import { deleteSubmissionPreservingHistory } from '../services/historyMaintenance.js';\n" + text;
  text = text.replace('const user = await User.findByIdAndDelete(req.userId);', 'const user = await User.findById(req.userId);');
  text = text.replace("    await UserDetails.findOneAndDelete({ user: req.userId });\n    await Submission.deleteMany({ userId: req.userId });", "    for (const submission of await Submission.find({ userId: req.userId })) {\n      await deleteSubmissionPreservingHistory(submission._id);\n    }\n    await UserDetails.findOneAndDelete({ user: req.userId });\n    await User.findByIdAndDelete(req.userId);");
  return text;
});
