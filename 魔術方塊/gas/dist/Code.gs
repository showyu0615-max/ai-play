function doGet() {
  return HtmlService.createTemplateFromFile('index')
    .evaluate()
    .setTitle('魔術方塊教學：一層一層學會還原')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}
