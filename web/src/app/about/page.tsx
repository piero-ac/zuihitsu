import type { Metadata } from "next";

export const metadata: Metadata = { title: "About · Zuihitsu" };

const CC_BY_SA = "https://creativecommons.org/licenses/by-sa/4.0/";

/** Credits for the data the app uses (ADR 0001). Licence obligations: see NOTICE.md in web/data/openjlpt. */
export default function AboutPage() {
  return (
    <>
      <h1>About Zuihitsu</h1>
      <p>
        Zuihitsu is a free app for practising Japanese writing. You write short Essays using grammar and vocabulary
        at your level, and get them graded.
      </p>

      <h2>Data sources</h2>
      <p>
        Vocab Items and kanji come from <a href="https://github.com/evanclan/OpenJLPT">OpenJLPT</a>, licensed under{" "}
        <a href={CC_BY_SA}>CC BY-SA 4.0</a>. OpenJLPT builds on:
      </p>
      <ul>
        <li>
          <a href="https://www.tanos.co.uk/jlpt/">Jonathan Waller&apos;s JLPT lists</a> (CC BY), which set the JLPT
          level of each word and kanji;
        </li>
        <li>
          the <a href="https://www.edrdg.org/jmdict/j_jmdict.html">JMdict</a> and{" "}
          <a href="https://www.edrdg.org/wiki/index.php/KANJIDIC_Project">KANJIDIC2</a> dictionary files, the property
          of the <a href="https://www.edrdg.org/">EDRDG</a>, used under its{" "}
          <a href="https://www.edrdg.org/edrdg/licence.html">licence</a> (<a href={CC_BY_SA}>CC BY-SA 4.0</a>);
        </li>
        <li>
          example sentences from <a href="https://tatoeba.org/">Tatoeba</a> (CC BY 2.0 FR).
        </li>
      </ul>
      <p>
        Word and kanji lists derived from this data are shared under the same licence,{" "}
        <a href={CC_BY_SA}>CC BY-SA 4.0</a>.
      </p>
    </>
  );
}
