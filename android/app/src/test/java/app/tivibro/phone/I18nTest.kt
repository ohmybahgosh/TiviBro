package app.tivibro.phone

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File
import java.util.Locale

/** The phone app's languages (I18n.kt), read from the same files as the web editor (service/editor/lang). */
class I18nTest {
    // The dictionaries in the repository, as the APK carries them (editor/lang/<code>.js).
    private val dir = listOf("../../service/editor/lang", "../service/editor/lang", "service/editor/lang").map(::File).first { it.isDirectory }
    private val read = { name: String -> File(dir, "$name.js").takeIf { it.exists() }?.readText() }

    @After fun english() = I18n.use("en", read)

    @Test fun localeToLanguage() {
        assertEquals("es-ES", I18n.codeFor(Locale("es", "ES")))
        assertEquals("es", I18n.codeFor(Locale("es", "MX")))
        assertEquals("pt-PT", I18n.codeFor(Locale("pt", "PT")))
        assertEquals("pt-BR", I18n.codeFor(Locale("pt")))
        assertEquals("ru", I18n.codeFor(Locale("ru", "RU")))
        assertEquals("hr", I18n.codeFor(Locale("sr", "RS")))   // a close language its speakers read
        assertEquals("es", I18n.codeFor(Locale("ca", "ES")))
        assertEquals("de", I18n.codeFor(Locale("de", "AT")))
        assertEquals("en", I18n.codeFor(Locale("ko", "KR")))
    }

    // The tabs' ids are English in every language: a translated one opened the Remote.
    @Test fun shortcutsOpenTheirTabsInEveryLanguage() {
        I18n.use("en", read)
        assertEquals("Guide", app.tivibro.phone.ui.Shortcut.GUIDE.label)
        val en = app.tivibro.phone.ui.Shortcut.entries.map { app.tivibro.phone.ui.Shortcut.tab(it, null) }
        I18n.use("fi", read)
        assertEquals(en, app.tivibro.phone.ui.Shortcut.entries.map { app.tivibro.phone.ui.Shortcut.tab(it, null) })
        assertEquals("Ohjelmaopas", app.tivibro.phone.ui.Shortcut.GUIDE.label)   // the name follows the language
    }

    // TiviBro answers in the phone's language: what the app acts on is known in that language and in English.
    // (That the TV words them the same: tests/unit/phone-says.test.js.)
    @Test fun theTvsMessagesAreKnownInEveryLanguage() {
        val gone = "That game isn't on the TV's Sports any more.  Pull to refresh."; val media = "Unknown My media request"
        for (code in listOf("en", "fi", "de", "ar", "pt-BR")) {
            I18n.use(code, read)
            if (code != "en") org.junit.Assert.assertNotEquals(gone, tr(gone))
            org.junit.Assert.assertTrue(code, app.tivibro.phone.proto.saysGameGone(tr(gone)) && app.tivibro.phone.proto.saysGameGone(gone))
            org.junit.Assert.assertTrue(code, app.tivibro.phone.proto.saysUnknownMedia(tr(media)) && app.tivibro.phone.proto.saysUnknownMedia(media))
            org.junit.Assert.assertFalse(code, app.tivibro.phone.proto.saysGameGone("x") || app.tivibro.phone.proto.saysUnknownMedia(null))
        }
    }

    // Opening TiviBro on a box that doesn't allow it: the helper's words (service/android.js) are known here.
    @Test fun whatToAllowOnABoxIsTranslated() {
        val why = "To open TiviBro from the phone, allow Display over other apps for TiviBro in the box's settings."
        org.junit.Assert.assertTrue(File(dir, "../../android.js").readText().contains(why.replace("'", "\\'")))
        I18n.use("fi", read)
        val said = app.tivibro.phone.proto.helperSays("Could not open TiviBro on the TV: " + why)
        assertEquals(tr(why), said)
        org.junit.Assert.assertNotEquals(why, said)
    }

    @Test fun helperAnswersAreTranslated() {
        I18n.use("fi", read)
        assertEquals("Tätä televisiota ei voi sammuttaa täältä.", app.tivibro.phone.proto.helperSays("This TV can't be turned off from here."))
        assertEquals("Televisio kieltäytyi: x", app.tivibro.phone.proto.helperSays("The TV refused: x"))
        assertEquals("not found", app.tivibro.phone.proto.helperSays("not found"))   // AppModel compares this one
        // Every sentence the helper says is known here: a new one in service/companion.js needs its line in helperSays().
        val js = File(dir, "../../companion.js").readText()
        val left = Regex("(?:reply|send)\\((?:res, )?\\d+, \\{ error: '((?:[^'\\\\]|\\\\.)*)'").findAll(js).map { it.groupValues[1].replace("\\'", "'") }
            .filter { it.first().isUpperCase() && !it.contains("sealed request") && it != "Turn on the phone app connection first." && !it.endsWith(" ") }.filter { app.tivibro.phone.proto.helperSays(it) == it }.toList()
        assertEquals(emptyList<String>(), left)
    }

    @Test fun englishFillsPlaceholders() {
        I18n.use("en", read)
        assertEquals("Settings", tr("Settings"))
        assertEquals("3 h", tr("{n} h", "n" to 3))
        assertEquals("1 playlist", trn(1, "{n} playlist", "{n} playlists"))
        assertEquals("2 playlists", trn(2, "{n} playlist", "{n} playlists"))
    }

    @Test fun spanishFromTheEditorsFile() {
        I18n.use("es", read)
        assertEquals("es", I18n.lang)
        assertEquals("Configuración", tr("Settings"))
        assertEquals("Text nobody translated", tr("Text nobody translated"))
    }

    @Test fun russianPluralForms() {
        assertEquals(0, I18n.plural("ru", 1)); assertEquals(0, I18n.plural("ru", 21))
        assertEquals(1, I18n.plural("ru", 3)); assertEquals(2, I18n.plural("ru", 11)); assertEquals(2, I18n.plural("ru", 5))
        assertEquals(0, I18n.plural("fr", 0)); assertEquals(0, I18n.plural("pt-BR", 1)); assertEquals(1, I18n.plural("es", 0))
        assertEquals(0, I18n.plural("ar", 0)); assertEquals(2, I18n.plural("ar", 2)); assertEquals(3, I18n.plural("ar", 10))
        assertEquals(4, I18n.plural("ar", 11)); assertEquals(5, I18n.plural("ar", 100)); assertEquals(3, I18n.plural("ar", 103))
        I18n.use("ru", read)
        assertEquals("21 изменение", trn(21, "{n} change", "{n} changes"))
        assertEquals("3 изменения", trn(3, "{n} change", "{n} changes"))
        assertEquals("5 изменений", trn(5, "{n} change", "{n} changes"))
    }

    @Test fun parseAndVariant() {
        val d = I18n.parseAdd("/* a comment */ I18n.add('es', { 'Edit': \"Editar\", // more\n  \"{n} h\": ['{n} hora', '{n} horas'], });")
        assertEquals("Editar", d["Edit"])
        assertEquals(listOf("{n} hora", "{n} horas"), d["{n} h"])
        val v = I18n.variant(mapOf("Computer" to "La computadora", "Phone" to "Celular"), "I18n.variant('es-ES', 'es', [['computadora', 'ordenador'], ['celular', 'móvil']], { 'Edit': 'Editar' });")
        assertEquals("La ordenador", v["Computer"])
        assertEquals("Móvil", v["Phone"])
        assertEquals("Editar", v["Edit"])
    }

    @Test fun spainAndPortugalBuiltFromTheirBase() {
        I18n.use("es-ES", read)
        assertEquals("es-ES", I18n.lang)
        I18n.use("pt-PT", read)
        assertEquals("pt-PT", I18n.lang)
        I18n.use("xx", read)
        assertEquals("en", I18n.lang)
    }

    @Test fun editorAddressCarriesTheLanguage() {
        I18n.use("fr", read)
        assertEquals("http://tv:8787/?lang=fr#settings", I18n.editorUrl("http://tv:8787/#settings"))
        assertEquals("http://tv:8787/?pw=1&lang=fr", I18n.editorUrl("http://tv:8787/?pw=1"))
        I18n.use("en", read)
        assertEquals("http://tv:8787/#x", I18n.editorUrl("http://tv:8787/#x"))
    }
}
