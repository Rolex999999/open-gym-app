const { withMainActivity } = require('expo/config-plugins');

const DONE = 'HealthConnectPermissionDelegate.setPermissionDelegate(this)';

function replaceOnce(contents, find, replacement) {
  if (contents.split(find).length !== 2) {
    throw new Error(`withStepAccess: MainActivity has changed. Expected "${find.trim()}" once.`);
  }
  return contents.replace(find, () => replacement);
}

/** Prepares Android's step question, and opens the credits page from its privacy link. */
function addStepAccess(contents) {
  if (contents.includes(DONE)) return contents;
  if (contents.includes('fun onNewIntent')) {
    throw new Error('withStepAccess: MainActivity has changed. It already has onNewIntent.');
  }
  let result = replaceOnce(
    contents,
    'import android.os.Build\n',
    `import android.content.Intent
import android.net.Uri
import android.os.Build
import dev.matinzd.healthconnect.permissions.HealthConnectPermissionDelegate
`,
  );
  result = replaceOnce(
    result,
    '    super.onCreate(null)\n',
    `    setIntent(privacyPageOr(intent))
    super.onCreate(null)
    // Without this, asking for step access crashes the app.
    ${DONE}
`,
  );
  return replaceOnce(
    result,
    'class MainActivity : ReactActivity() {\n',
    `class MainActivity : ReactActivity() {
  /** Android's privacy link opens the page that explains what happens to the steps. */
  private fun privacyPageOr(intent: Intent): Intent = when (intent.action) {
    "androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE",
    "android.intent.action.VIEW_PERMISSION_USAGE" ->
      Intent(Intent.ACTION_VIEW, Uri.parse("gymapp://credits"))
    else -> intent
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(privacyPageOr(intent))
  }

`,
  );
}

module.exports = (config) =>
  withMainActivity(config, (c) => {
    // Windows may use other line endings.
    c.modResults.contents = addStepAccess(c.modResults.contents.replace(/\r\n/g, '\n'));
    return c;
  });
module.exports.addStepAccess = addStepAccess;
