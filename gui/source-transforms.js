(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./source-types'));else root.SourceTransforms=factory(root.SourceTypes);})(typeof globalThis!=='undefined'?globalThis:this,function(Types){
  'use strict';
  // Installed BarTender12.1.0 source casing; exhaustive scalar evidence in source follow-up.
  const nativeUppercase={"61":"A","62":"B","63":"C","64":"D","65":"E","66":"F","67":"G","68":"H","69":"I","70":"P","71":"Q","72":"R","73":"S","74":"T","75":"U","76":"V","77":"W","78":"X","79":"Y","101":"Ā","103":"Ă","105":"Ą","107":"Ć","109":"Ĉ","111":"Đ","113":"Ē","115":"Ĕ","117":"Ė","119":"Ę","121":"Ġ","123":"Ģ","125":"Ĥ","127":"Ħ","129":"Ĩ","131":"I","133":"Ĳ","135":"Ĵ","137":"Ķ","140":"Ŀ","142":"Ł","144":"Ń","146":"Ņ","148":"Ň","151":"Ő","153":"Œ","155":"Ŕ","157":"Ŗ","159":"Ř","161":"Š","163":"Ţ","165":"Ť","167":"Ŧ","169":"Ũ","171":"Ű","173":"Ų","175":"Ŵ","177":"Ŷ","180":"Ƀ","183":"Ƃ","185":"Ƅ","188":"Ƈ","192":"Ƒ","195":"Ƕ","199":"Ƙ","201":"Ȁ","203":"Ȃ","205":"Ȅ","207":"Ȇ","209":"Ȉ","211":"Ȑ","213":"Ȓ","215":"Ȕ","217":"Ȗ","219":"Ș","223":"Ȣ","225":"Ȥ","227":"Ȧ","229":"Ȩ","231":"Ȱ","233":"Ȳ","242":"Ɂ","247":"Ɇ","249":"Ɉ","250":"Ɐ","251":"Ɑ","253":"Ɓ","254":"Ɔ","256":"Ɖ","257":"Ɗ","259":"Ə","260":"Ɠ","263":"Ɣ","268":"Ɨ","269":"Ɩ","271":"Ɱ","272":"Ɲ","275":"Ɵ","280":"Ʀ","283":"Ʃ","288":"Ʈ","289":"Ʉ","292":"Ʒ","345":"Ι","371":"Ͱ","373":"Ͳ","377":"Ͷ","430":"А","431":"Б","432":"В","433":"Г","434":"Д","435":"Е","436":"Ж","437":"З","438":"И","439":"Й","440":"Р","441":"С","442":"Т","443":"У","444":"Ф","445":"Х","446":"Ц","447":"Ч","448":"Ш","449":"Щ","450":"Ѐ","451":"Ё","452":"Ђ","453":"Ѓ","454":"Є","455":"Ѕ","456":"І","457":"Ї","458":"Ј","459":"Љ","461":"Ѡ","463":"Ѣ","465":"Ѥ","467":"Ѧ","469":"Ѩ","471":"Ѱ","473":"Ѳ","475":"Ѵ","477":"Ѷ","479":"Ѹ","481":"Ҁ","491":"Ґ","493":"Ғ","495":"Ҕ","497":"Җ","499":"Ҙ","501":"Ԁ","503":"Ԃ","505":"Ԅ","507":"Ԇ","509":"Ԉ","511":"Ԑ","513":"Ԓ","515":"Ԕ","517":"Ԗ","519":"Ԙ","521":"Ԡ","523":"Ԣ","561":"Ա","562":"Բ","563":"Գ","564":"Դ","565":"Ե","566":"Զ","567":"Է","568":"Ը","569":"Թ","570":"Հ","571":"Ձ","572":"Ղ","573":"Ճ","574":"Մ","575":"Յ","576":"Ն","577":"Շ","578":"Ո","579":"Չ","580":"Ր","581":"Ց","582":"Ւ","583":"Փ","584":"Ք","585":"Օ","586":"Ֆ","2170":"Ⅰ","2171":"Ⅱ","2172":"Ⅲ","2173":"Ⅳ","2174":"Ⅴ","2175":"Ⅵ","2176":"Ⅶ","2177":"Ⅷ","2178":"Ⅸ","2179":"Ⅹ","2184":"Ↄ","10428":"𐐀","10429":"𐐁","10430":"𐐈","10431":"𐐉","10432":"𐐊","10433":"𐐋","10434":"𐐌","10435":"𐐍","10436":"𐐎","10437":"𐐏","10438":"𐐐","10439":"𐐑","10440":"𐐘","10441":"𐐙","10442":"𐐚","10443":"𐐛","10444":"𐐜","10445":"𐐝","10446":"𐐞","10447":"𐐟","10448":"𐐠","10449":"𐐡","6a":"J","6b":"K","6c":"L","6d":"M","6e":"N","6f":"O","7a":"Z","b5":"Μ","e0":"À","e1":"Á","e2":"Â","e3":"Ã","e4":"Ä","e5":"Å","e6":"Æ","e7":"Ç","e8":"È","e9":"É","ea":"Ê","eb":"Ë","ec":"Ì","ed":"Í","ee":"Î","ef":"Ï","f0":"Ð","f1":"Ñ","f2":"Ò","f3":"Ó","f4":"Ô","f5":"Õ","f6":"Ö","f8":"Ø","f9":"Ù","fa":"Ú","fb":"Û","fc":"Ü","fd":"Ý","fe":"Þ","ff":"Ÿ","10b":"Ċ","10d":"Č","10f":"Ď","11b":"Ě","11d":"Ĝ","11f":"Ğ","12b":"Ī","12d":"Ĭ","12f":"Į","13a":"Ĺ","13c":"Ļ","13e":"Ľ","14b":"Ŋ","14d":"Ō","14f":"Ŏ","15b":"Ś","15d":"Ŝ","15f":"Ş","16b":"Ū","16d":"Ŭ","16f":"Ů","17a":"Ź","17c":"Ż","17e":"Ž","17f":"S","18c":"Ƌ","19a":"Ƚ","19e":"Ƞ","1a1":"Ơ","1a3":"Ƣ","1a5":"Ƥ","1a8":"Ƨ","1ad":"Ƭ","1b0":"Ư","1b4":"Ƴ","1b6":"Ƶ","1b9":"Ƹ","1bd":"Ƽ","1bf":"Ƿ","1c5":"Ǆ","1c6":"Ǆ","1c8":"Ǉ","1c9":"Ǉ","1cb":"Ǌ","1cc":"Ǌ","1ce":"Ǎ","1d0":"Ǐ","1d2":"Ǒ","1d4":"Ǔ","1d6":"Ǖ","1d8":"Ǘ","1da":"Ǚ","1dc":"Ǜ","1dd":"Ǝ","1df":"Ǟ","1e1":"Ǡ","1e3":"Ǣ","1e5":"Ǥ","1e7":"Ǧ","1e9":"Ǩ","1eb":"Ǫ","1ed":"Ǭ","1ef":"Ǯ","1f2":"Ǳ","1f3":"Ǳ","1f5":"Ǵ","1f9":"Ǹ","1fb":"Ǻ","1fd":"Ǽ","1ff":"Ǿ","20b":"Ȋ","20d":"Ȍ","20f":"Ȏ","21b":"Ț","21d":"Ȝ","21f":"Ȟ","22b":"Ȫ","22d":"Ȭ","22f":"Ȯ","23c":"Ȼ","24b":"Ɋ","24d":"Ɍ","24f":"Ɏ","25b":"Ɛ","26b":"Ɫ","26f":"Ɯ","27d":"Ɽ","28a":"Ʊ","28b":"Ʋ","28c":"Ʌ","37b":"Ͻ","37c":"Ͼ","37d":"Ͽ","3ac":"Ά","3ad":"Έ","3ae":"Ή","3af":"Ί","3b1":"Α","3b2":"Β","3b3":"Γ","3b4":"Δ","3b5":"Ε","3b6":"Ζ","3b7":"Η","3b8":"Θ","3b9":"Ι","3ba":"Κ","3bb":"Λ","3bc":"Μ","3bd":"Ν","3be":"Ξ","3bf":"Ο","3c0":"Π","3c1":"Ρ","3c2":"Σ","3c3":"Σ","3c4":"Τ","3c5":"Υ","3c6":"Φ","3c7":"Χ","3c8":"Ψ","3c9":"Ω","3ca":"Ϊ","3cb":"Ϋ","3cc":"Ό","3cd":"Ύ","3ce":"Ώ","3d0":"Β","3d1":"Θ","3d5":"Φ","3d6":"Π","3d7":"Ϗ","3d9":"Ϙ","3db":"Ϛ","3dd":"Ϝ","3df":"Ϟ","3e1":"Ϡ","3e3":"Ϣ","3e5":"Ϥ","3e7":"Ϧ","3e9":"Ϩ","3eb":"Ϫ","3ed":"Ϭ","3ef":"Ϯ","3f0":"Κ","3f1":"Ρ","3f2":"Ϲ","3f5":"Ε","3f8":"Ϸ","3fb":"Ϻ","43a":"К","43b":"Л","43c":"М","43d":"Н","43e":"О","43f":"П","44a":"Ъ","44b":"Ы","44c":"Ь","44d":"Э","44e":"Ю","44f":"Я","45a":"Њ","45b":"Ћ","45c":"Ќ","45d":"Ѝ","45e":"Ў","45f":"Џ","46b":"Ѫ","46d":"Ѭ","46f":"Ѯ","47b":"Ѻ","47d":"Ѽ","47f":"Ѿ","48b":"Ҋ","48d":"Ҍ","48f":"Ҏ","49b":"Қ","49d":"Ҝ","49f":"Ҟ","4a1":"Ҡ","4a3":"Ң","4a5":"Ҥ","4a7":"Ҧ","4a9":"Ҩ","4ab":"Ҫ","4ad":"Ҭ","4af":"Ү","4b1":"Ұ","4b3":"Ҳ","4b5":"Ҵ","4b7":"Ҷ","4b9":"Ҹ","4bb":"Һ","4bd":"Ҽ","4bf":"Ҿ","4c2":"Ӂ","4c4":"Ӄ","4c6":"Ӆ","4c8":"Ӈ","4ca":"Ӊ","4cc":"Ӌ","4ce":"Ӎ","4cf":"Ӏ","4d1":"Ӑ","4d3":"Ӓ","4d5":"Ӕ","4d7":"Ӗ","4d9":"Ә","4db":"Ӛ","4dd":"Ӝ","4df":"Ӟ","4e1":"Ӡ","4e3":"Ӣ","4e5":"Ӥ","4e7":"Ӧ","4e9":"Ө","4eb":"Ӫ","4ed":"Ӭ","4ef":"Ӯ","4f1":"Ӱ","4f3":"Ӳ","4f5":"Ӵ","4f7":"Ӷ","4f9":"Ӹ","4fb":"Ӻ","4fd":"Ӽ","4ff":"Ӿ","50b":"Ԋ","50d":"Ԍ","50f":"Ԏ","51b":"Ԛ","51d":"Ԝ","51f":"Ԟ","56a":"Ժ","56b":"Ի","56c":"Լ","56d":"Խ","56e":"Ծ","56f":"Կ","57a":"Պ","57b":"Ջ","57c":"Ռ","57d":"Ս","57e":"Վ","57f":"Տ","1d79":"Ᵹ","1d7d":"Ᵽ","1e01":"Ḁ","1e03":"Ḃ","1e05":"Ḅ","1e07":"Ḇ","1e09":"Ḉ","1e0b":"Ḋ","1e0d":"Ḍ","1e0f":"Ḏ","1e11":"Ḑ","1e13":"Ḓ","1e15":"Ḕ","1e17":"Ḗ","1e19":"Ḙ","1e1b":"Ḛ","1e1d":"Ḝ","1e1f":"Ḟ","1e21":"Ḡ","1e23":"Ḣ","1e25":"Ḥ","1e27":"Ḧ","1e29":"Ḩ","1e2b":"Ḫ","1e2d":"Ḭ","1e2f":"Ḯ","1e31":"Ḱ","1e33":"Ḳ","1e35":"Ḵ","1e37":"Ḷ","1e39":"Ḹ","1e3b":"Ḻ","1e3d":"Ḽ","1e3f":"Ḿ","1e41":"Ṁ","1e43":"Ṃ","1e45":"Ṅ","1e47":"Ṇ","1e49":"Ṉ","1e4b":"Ṋ","1e4d":"Ṍ","1e4f":"Ṏ","1e51":"Ṑ","1e53":"Ṓ","1e55":"Ṕ","1e57":"Ṗ","1e59":"Ṙ","1e5b":"Ṛ","1e5d":"Ṝ","1e5f":"Ṟ","1e61":"Ṡ","1e63":"Ṣ","1e65":"Ṥ","1e67":"Ṧ","1e69":"Ṩ","1e6b":"Ṫ","1e6d":"Ṭ","1e6f":"Ṯ","1e71":"Ṱ","1e73":"Ṳ","1e75":"Ṵ","1e77":"Ṷ","1e79":"Ṹ","1e7b":"Ṻ","1e7d":"Ṽ","1e7f":"Ṿ","1e81":"Ẁ","1e83":"Ẃ","1e85":"Ẅ","1e87":"Ẇ","1e89":"Ẉ","1e8b":"Ẋ","1e8d":"Ẍ","1e8f":"Ẏ","1e91":"Ẑ","1e93":"Ẓ","1e95":"Ẕ","1e9b":"Ṡ","1ea1":"Ạ","1ea3":"Ả","1ea5":"Ấ","1ea7":"Ầ","1ea9":"Ẩ","1eab":"Ẫ","1ead":"Ậ","1eaf":"Ắ","1eb1":"Ằ","1eb3":"Ẳ","1eb5":"Ẵ","1eb7":"Ặ","1eb9":"Ẹ","1ebb":"Ẻ","1ebd":"Ẽ","1ebf":"Ế","1ec1":"Ề","1ec3":"Ể","1ec5":"Ễ","1ec7":"Ệ","1ec9":"Ỉ","1ecb":"Ị","1ecd":"Ọ","1ecf":"Ỏ","1ed1":"Ố","1ed3":"Ồ","1ed5":"Ổ","1ed7":"Ỗ","1ed9":"Ộ","1edb":"Ớ","1edd":"Ờ","1edf":"Ở","1ee1":"Ỡ","1ee3":"Ợ","1ee5":"Ụ","1ee7":"Ủ","1ee9":"Ứ","1eeb":"Ừ","1eed":"Ử","1eef":"Ữ","1ef1":"Ự","1ef3":"Ỳ","1ef5":"Ỵ","1ef7":"Ỷ","1ef9":"Ỹ","1efb":"Ỻ","1efd":"Ỽ","1eff":"Ỿ","1f00":"Ἀ","1f01":"Ἁ","1f02":"Ἂ","1f03":"Ἃ","1f04":"Ἄ","1f05":"Ἅ","1f06":"Ἆ","1f07":"Ἇ","1f10":"Ἐ","1f11":"Ἑ","1f12":"Ἒ","1f13":"Ἓ","1f14":"Ἔ","1f15":"Ἕ","1f20":"Ἠ","1f21":"Ἡ","1f22":"Ἢ","1f23":"Ἣ","1f24":"Ἤ","1f25":"Ἥ","1f26":"Ἦ","1f27":"Ἧ","1f30":"Ἰ","1f31":"Ἱ","1f32":"Ἲ","1f33":"Ἳ","1f34":"Ἴ","1f35":"Ἵ","1f36":"Ἶ","1f37":"Ἷ","1f40":"Ὀ","1f41":"Ὁ","1f42":"Ὂ","1f43":"Ὃ","1f44":"Ὄ","1f45":"Ὅ","1f51":"Ὑ","1f53":"Ὓ","1f55":"Ὕ","1f57":"Ὗ","1f60":"Ὠ","1f61":"Ὡ","1f62":"Ὢ","1f63":"Ὣ","1f64":"Ὤ","1f65":"Ὥ","1f66":"Ὦ","1f67":"Ὧ","1f70":"Ὰ","1f71":"Ά","1f72":"Ὲ","1f73":"Έ","1f74":"Ὴ","1f75":"Ή","1f76":"Ὶ","1f77":"Ί","1f78":"Ὸ","1f79":"Ό","1f7a":"Ὺ","1f7b":"Ύ","1f7c":"Ὼ","1f7d":"Ώ","1f80":"ᾈ","1f81":"ᾉ","1f82":"ᾊ","1f83":"ᾋ","1f84":"ᾌ","1f85":"ᾍ","1f86":"ᾎ","1f87":"ᾏ","1f90":"ᾘ","1f91":"ᾙ","1f92":"ᾚ","1f93":"ᾛ","1f94":"ᾜ","1f95":"ᾝ","1f96":"ᾞ","1f97":"ᾟ","1fa0":"ᾨ","1fa1":"ᾩ","1fa2":"ᾪ","1fa3":"ᾫ","1fa4":"ᾬ","1fa5":"ᾭ","1fa6":"ᾮ","1fa7":"ᾯ","1fb0":"Ᾰ","1fb1":"Ᾱ","1fb3":"ᾼ","1fbe":"Ι","1fc3":"ῌ","1fd0":"Ῐ","1fd1":"Ῑ","1fe0":"Ῠ","1fe1":"Ῡ","1fe5":"Ῥ","1ff3":"ῼ","214e":"Ⅎ","217a":"Ⅺ","217b":"Ⅻ","217c":"Ⅼ","217d":"Ⅽ","217e":"Ⅾ","217f":"Ⅿ","24d0":"Ⓐ","24d1":"Ⓑ","24d2":"Ⓒ","24d3":"Ⓓ","24d4":"Ⓔ","24d5":"Ⓕ","24d6":"Ⓖ","24d7":"Ⓗ","24d8":"Ⓘ","24d9":"Ⓙ","24da":"Ⓚ","24db":"Ⓛ","24dc":"Ⓜ","24dd":"Ⓝ","24de":"Ⓞ","24df":"Ⓟ","24e0":"Ⓠ","24e1":"Ⓡ","24e2":"Ⓢ","24e3":"Ⓣ","24e4":"Ⓤ","24e5":"Ⓥ","24e6":"Ⓦ","24e7":"Ⓧ","24e8":"Ⓨ","24e9":"Ⓩ","2c30":"Ⰰ","2c31":"Ⰱ","2c32":"Ⰲ","2c33":"Ⰳ","2c34":"Ⰴ","2c35":"Ⰵ","2c36":"Ⰶ","2c37":"Ⰷ","2c38":"Ⰸ","2c39":"Ⰹ","2c3a":"Ⰺ","2c3b":"Ⰻ","2c3c":"Ⰼ","2c3d":"Ⰽ","2c3e":"Ⰾ","2c3f":"Ⰿ","2c40":"Ⱀ","2c41":"Ⱁ","2c42":"Ⱂ","2c43":"Ⱃ","2c44":"Ⱄ","2c45":"Ⱅ","2c46":"Ⱆ","2c47":"Ⱇ","2c48":"Ⱈ","2c49":"Ⱉ","2c4a":"Ⱊ","2c4b":"Ⱋ","2c4c":"Ⱌ","2c4d":"Ⱍ","2c4e":"Ⱎ","2c4f":"Ⱏ","2c50":"Ⱐ","2c51":"Ⱑ","2c52":"Ⱒ","2c53":"Ⱓ","2c54":"Ⱔ","2c55":"Ⱕ","2c56":"Ⱖ","2c57":"Ⱗ","2c58":"Ⱘ","2c59":"Ⱙ","2c5a":"Ⱚ","2c5b":"Ⱛ","2c5c":"Ⱜ","2c5d":"Ⱝ","2c5e":"Ⱞ","2c61":"Ⱡ","2c65":"Ⱥ","2c66":"Ⱦ","2c68":"Ⱨ","2c6a":"Ⱪ","2c6c":"Ⱬ","2c73":"Ⱳ","2c76":"Ⱶ","2c81":"Ⲁ","2c83":"Ⲃ","2c85":"Ⲅ","2c87":"Ⲇ","2c89":"Ⲉ","2c8b":"Ⲋ","2c8d":"Ⲍ","2c8f":"Ⲏ","2c91":"Ⲑ","2c93":"Ⲓ","2c95":"Ⲕ","2c97":"Ⲗ","2c99":"Ⲙ","2c9b":"Ⲛ","2c9d":"Ⲝ","2c9f":"Ⲟ","2ca1":"Ⲡ","2ca3":"Ⲣ","2ca5":"Ⲥ","2ca7":"Ⲧ","2ca9":"Ⲩ","2cab":"Ⲫ","2cad":"Ⲭ","2caf":"Ⲯ","2cb1":"Ⲱ","2cb3":"Ⲳ","2cb5":"Ⲵ","2cb7":"Ⲷ","2cb9":"Ⲹ","2cbb":"Ⲻ","2cbd":"Ⲽ","2cbf":"Ⲿ","2cc1":"Ⳁ","2cc3":"Ⳃ","2cc5":"Ⳅ","2cc7":"Ⳇ","2cc9":"Ⳉ","2ccb":"Ⳋ","2ccd":"Ⳍ","2ccf":"Ⳏ","2cd1":"Ⳑ","2cd3":"Ⳓ","2cd5":"Ⳕ","2cd7":"Ⳗ","2cd9":"Ⳙ","2cdb":"Ⳛ","2cdd":"Ⳝ","2cdf":"Ⳟ","2ce1":"Ⳡ","2ce3":"Ⳣ","2d00":"Ⴀ","2d01":"Ⴁ","2d02":"Ⴂ","2d03":"Ⴃ","2d04":"Ⴄ","2d05":"Ⴅ","2d06":"Ⴆ","2d07":"Ⴇ","2d08":"Ⴈ","2d09":"Ⴉ","2d0a":"Ⴊ","2d0b":"Ⴋ","2d0c":"Ⴌ","2d0d":"Ⴍ","2d0e":"Ⴎ","2d0f":"Ⴏ","2d10":"Ⴐ","2d11":"Ⴑ","2d12":"Ⴒ","2d13":"Ⴓ","2d14":"Ⴔ","2d15":"Ⴕ","2d16":"Ⴖ","2d17":"Ⴗ","2d18":"Ⴘ","2d19":"Ⴙ","2d1a":"Ⴚ","2d1b":"Ⴛ","2d1c":"Ⴜ","2d1d":"Ⴝ","2d1e":"Ⴞ","2d1f":"Ⴟ","2d20":"Ⴠ","2d21":"Ⴡ","2d22":"Ⴢ","2d23":"Ⴣ","2d24":"Ⴤ","2d25":"Ⴥ","a641":"Ꙁ","a643":"Ꙃ","a645":"Ꙅ","a647":"Ꙇ","a649":"Ꙉ","a64b":"Ꙋ","a64d":"Ꙍ","a64f":"Ꙏ","a651":"Ꙑ","a653":"Ꙓ","a655":"Ꙕ","a657":"Ꙗ","a659":"Ꙙ","a65b":"Ꙛ","a65d":"Ꙝ","a65f":"Ꙟ","a663":"Ꙣ","a665":"Ꙥ","a667":"Ꙧ","a669":"Ꙩ","a66b":"Ꙫ","a66d":"Ꙭ","a681":"Ꚁ","a683":"Ꚃ","a685":"Ꚅ","a687":"Ꚇ","a689":"Ꚉ","a68b":"Ꚋ","a68d":"Ꚍ","a68f":"Ꚏ","a691":"Ꚑ","a693":"Ꚓ","a695":"Ꚕ","a697":"Ꚗ","a723":"Ꜣ","a725":"Ꜥ","a727":"Ꜧ","a729":"Ꜩ","a72b":"Ꜫ","a72d":"Ꜭ","a72f":"Ꜯ","a733":"Ꜳ","a735":"Ꜵ","a737":"Ꜷ","a739":"Ꜹ","a73b":"Ꜻ","a73d":"Ꜽ","a73f":"Ꜿ","a741":"Ꝁ","a743":"Ꝃ","a745":"Ꝅ","a747":"Ꝇ","a749":"Ꝉ","a74b":"Ꝋ","a74d":"Ꝍ","a74f":"Ꝏ","a751":"Ꝑ","a753":"Ꝓ","a755":"Ꝕ","a757":"Ꝗ","a759":"Ꝙ","a75b":"Ꝛ","a75d":"Ꝝ","a75f":"Ꝟ","a761":"Ꝡ","a763":"Ꝣ","a765":"Ꝥ","a767":"Ꝧ","a769":"Ꝩ","a76b":"Ꝫ","a76d":"Ꝭ","a76f":"Ꝯ","a77a":"Ꝺ","a77c":"Ꝼ","a77f":"Ꝿ","a781":"Ꞁ","a783":"Ꞃ","a785":"Ꞅ","a787":"Ꞇ","a78c":"Ꞌ","ff41":"Ａ","ff42":"Ｂ","ff43":"Ｃ","ff44":"Ｄ","ff45":"Ｅ","ff46":"Ｆ","ff47":"Ｇ","ff48":"Ｈ","ff49":"Ｉ","ff4a":"Ｊ","ff4b":"Ｋ","ff4c":"Ｌ","ff4d":"Ｍ","ff4e":"Ｎ","ff4f":"Ｏ","ff50":"Ｐ","ff51":"Ｑ","ff52":"Ｒ","ff53":"Ｓ","ff54":"Ｔ","ff55":"Ｕ","ff56":"Ｖ","ff57":"Ｗ","ff58":"Ｘ","ff59":"Ｙ","ff5a":"Ｚ","1042a":"𐐂","1042b":"𐐃","1042c":"𐐄","1042d":"𐐅","1042e":"𐐆","1042f":"𐐇","1043a":"𐐒","1043b":"𐐓","1043c":"𐐔","1043d":"𐐕","1043e":"𐐖","1043f":"𐐗","1044a":"𐐢","1044b":"𐐣","1044c":"𐐤","1044d":"𐐥","1044e":"𐐦","1044f":"𐐧"};
  const nativeFilterRanges={"native-digits":[[48,57],[1632,1641],[1776,1785],[2406,2415],[2534,2543],[2662,2671],[2790,2799],[2918,2927],[3046,3055],[3174,3183],[3302,3311],[3430,3439],[3664,3673],[3792,3801],[3872,3881],[4160,4169],[4240,4249],[4969,4977],[6112,6121],[6160,6169],[6470,6479],[6608,6617],[6992,7001],[7088,7097],[7232,7241],[7248,7257],[8304,8313],[8320,8329],[42528,42537],[43216,43225],[43264,43273],[43600,43609],[65296,65305],[66720,66729],[120782,120831]],"native-letters":[[65,90],[97,122],[170,170],[181,181],[186,186],[192,214],[216,246],[248,696],[699,705],[720,721],[736,740],[750,750],[880,883],[886,887],[890,893],[902,902],[904,906],[908,908],[910,929],[931,1013],[1015,1153],[1162,1315],[1329,1366],[1369,1369],[1377,1415],[1488,1514],[1520,1522],[1569,1610],[1646,1647],[1649,1747],[1749,1749],[1765,1766],[1774,1775],[1786,1788],[1791,1791],[1808,1808],[1810,1839],[1869,1957],[1969,1969],[1994,2026],[2036,2037],[2042,2042],[2308,2361],[2365,2365],[2384,2384],[2392,2401],[2417,2418],[2427,2431],[2437,2444],[2447,2448],[2451,2472],[2474,2480],[2482,2482],[2486,2489],[2493,2493],[2510,2510],[2524,2525],[2527,2529],[2544,2545],[2565,2570],[2575,2576],[2579,2600],[2602,2608],[2610,2611],[2613,2614],[2616,2617],[2649,2652],[2654,2654],[2674,2676],[2693,2701],[2703,2705],[2707,2728],[2730,2736],[2738,2739],[2741,2745],[2749,2749],[2768,2768],[2784,2785],[2821,2828],[2831,2832],[2835,2856],[2858,2864],[2866,2867],[2869,2873],[2877,2877],[2908,2909],[2911,2913],[2929,2929],[2947,2947],[2949,2954],[2958,2960],[2962,2965],[2969,2970],[2972,2972],[2974,2975],[2979,2980],[2984,2986],[2990,3001],[3024,3024],[3077,3084],[3086,3088],[3090,3112],[3114,3123],[3125,3129],[3133,3133],[3160,3161],[3168,3169],[3205,3212],[3214,3216],[3218,3240],[3242,3251],[3253,3257],[3261,3261],[3294,3294],[3296,3297],[3333,3340],[3342,3344],[3346,3368],[3370,3385],[3389,3389],[3424,3425],[3450,3455],[3461,3478],[3482,3505],[3507,3515],[3517,3517],[3520,3526],[3585,3642],[3648,3662],[3713,3714],[3716,3716],[3719,3720],[3722,3722],[3725,3725],[3732,3735],[3737,3743],[3745,3747],[3749,3749],[3751,3751],[3754,3755],[3757,3760],[3762,3763],[3773,3773],[3776,3780],[3782,3782],[3804,3805],[3840,3840],[3904,3911],[3913,3948],[3976,3979],[4096,4138],[4159,4159],[4176,4181],[4186,4189],[4193,4193],[4197,4198],[4206,4208],[4213,4225],[4238,4238],[4256,4293],[4304,4346],[4348,4348],[4352,4441],[4447,4514],[4520,4601],[4608,4680],[4682,4685],[4688,4694],[4696,4696],[4698,4701],[4704,4744],[4746,4749],[4752,4784],[4786,4789],[4792,4798],[4800,4800],[4802,4805],[4808,4822],[4824,4880],[4882,4885],[4888,4954],[4992,5007],[5024,5108],[5121,5740],[5743,5750],[5761,5786],[5792,5866],[5870,5872],[5888,5900],[5902,5905],[5920,5937],[5952,5969],[5984,5996],[5998,6000],[6016,6067],[6103,6103],[6108,6108],[6176,6263],[6272,6312],[6314,6314],[6400,6428],[6480,6509],[6512,6516],[6528,6569],[6593,6599],[6656,6678],[6917,6963],[6981,6987],[7043,7072],[7086,7087],[7168,7203],[7245,7247],[7258,7293],[7424,7615],[7680,7957],[7960,7965],[7968,8005],[8008,8013],[8016,8023],[8025,8025],[8027,8027],[8029,8029],[8031,8061],[8064,8116],[8118,8124],[8126,8126],[8130,8132],[8134,8140],[8144,8147],[8150,8155],[8160,8172],[8178,8180],[8182,8188],[8305,8305],[8319,8319],[8336,8340],[8450,8450],[8455,8455],[8458,8467],[8469,8469],[8473,8477],[8484,8484],[8486,8486],[8488,8488],[8490,8493],[8495,8505],[8508,8511],[8517,8521],[8526,8526],[8544,8584],[11264,11310],[11312,11358],[11360,11375],[11377,11389],[11392,11492],[11520,11557],[11568,11621],[11631,11631],[11648,11670],[11680,11686],[11688,11694],[11696,11702],[11704,11710],[11712,11718],[11720,11726],[11728,11734],[11736,11742],[12293,12295],[12321,12329],[12344,12348],[12353,12438],[12449,12538],[12549,12589],[12593,12686],[12704,12727],[13312,19893],[19968,40899],[40960,42124],[42240,42508],[42512,42527],[42538,42539],[42560,42591],[42594,42606],[42624,42647],[42786,42887],[42891,42892],[43003,43009],[43011,43013],[43015,43018],[43020,43042],[43072,43123],[43138,43187],[43274,43301],[43312,43334],[43520,43560],[43584,43586],[43588,43595],[44032,55203],[63744,64045],[64048,64106],[64112,64217],[64256,64262],[64275,64279],[64285,64285],[64287,64296],[64298,64310],[64312,64316],[64318,64318],[64320,64321],[64323,64324],[64326,64433],[64467,64829],[64848,64911],[64914,64967],[65008,65019],[65136,65140],[65142,65276],[65313,65338],[65345,65370],[65440,65470],[65474,65479],[65482,65487],[65490,65495],[65498,65500],[65536,65547],[65549,65574],[65576,65594],[65596,65597],[65599,65613],[65616,65629],[65664,65786],[65856,65908],[66176,66204],[66208,66256],[66304,66334],[66352,66378],[66432,66461],[66464,66499],[66504,66511],[66513,66517],[66560,66717],[67584,67589],[67592,67592],[67594,67637],[67639,67640],[67644,67644],[67647,67647],[67840,67861],[67872,67897],[68096,68099],[68101,68102],[68108,68115],[68117,68119],[68121,68147],[73728,74606],[74752,74850],[119808,119892],[119894,119964],[119966,119967],[119970,119970],[119973,119974],[119977,119980],[119982,119993],[119995,119995],[119997,120003],[120005,120069],[120071,120074],[120077,120084],[120086,120092],[120094,120121],[120123,120126],[120128,120132],[120134,120134],[120138,120144],[120146,120485],[120488,120512],[120514,120538],[120540,120570],[120572,120596],[120598,120628],[120630,120654],[120656,120686],[120688,120712],[120714,120744],[120746,120770],[120772,120779],[131072,173782],[194560,195101]],"native-alphanumeric":[[48,57],[65,90],[97,122],[170,170],[181,181],[186,186],[192,214],[216,246],[248,696],[699,705],[720,721],[736,740],[750,750],[880,883],[886,887],[890,893],[902,902],[904,906],[908,908],[910,929],[931,1013],[1015,1153],[1162,1315],[1329,1366],[1369,1369],[1377,1415],[1488,1514],[1520,1522],[1569,1610],[1632,1641],[1646,1647],[1649,1747],[1749,1749],[1765,1766],[1774,1788],[1791,1791],[1808,1808],[1810,1839],[1869,1957],[1969,1969],[1994,2026],[2036,2037],[2042,2042],[2308,2361],[2365,2365],[2384,2384],[2392,2401],[2406,2415],[2417,2418],[2427,2431],[2437,2444],[2447,2448],[2451,2472],[2474,2480],[2482,2482],[2486,2489],[2493,2493],[2510,2510],[2524,2525],[2527,2529],[2534,2545],[2565,2570],[2575,2576],[2579,2600],[2602,2608],[2610,2611],[2613,2614],[2616,2617],[2649,2652],[2654,2654],[2662,2671],[2674,2676],[2693,2701],[2703,2705],[2707,2728],[2730,2736],[2738,2739],[2741,2745],[2749,2749],[2768,2768],[2784,2785],[2790,2799],[2821,2828],[2831,2832],[2835,2856],[2858,2864],[2866,2867],[2869,2873],[2877,2877],[2908,2909],[2911,2913],[2918,2927],[2929,2929],[2947,2947],[2949,2954],[2958,2960],[2962,2965],[2969,2970],[2972,2972],[2974,2975],[2979,2980],[2984,2986],[2990,3001],[3024,3024],[3046,3055],[3077,3084],[3086,3088],[3090,3112],[3114,3123],[3125,3129],[3133,3133],[3160,3161],[3168,3169],[3174,3183],[3205,3212],[3214,3216],[3218,3240],[3242,3251],[3253,3257],[3261,3261],[3294,3294],[3296,3297],[3302,3311],[3333,3340],[3342,3344],[3346,3368],[3370,3385],[3389,3389],[3424,3425],[3430,3439],[3450,3455],[3461,3478],[3482,3505],[3507,3515],[3517,3517],[3520,3526],[3585,3642],[3648,3662],[3664,3673],[3713,3714],[3716,3716],[3719,3720],[3722,3722],[3725,3725],[3732,3735],[3737,3743],[3745,3747],[3749,3749],[3751,3751],[3754,3755],[3757,3760],[3762,3763],[3773,3773],[3776,3780],[3782,3782],[3792,3801],[3804,3805],[3840,3840],[3872,3881],[3904,3911],[3913,3948],[3976,3979],[4096,4138],[4159,4169],[4176,4181],[4186,4189],[4193,4193],[4197,4198],[4206,4208],[4213,4225],[4238,4238],[4240,4249],[4256,4293],[4304,4346],[4348,4348],[4352,4441],[4447,4514],[4520,4601],[4608,4680],[4682,4685],[4688,4694],[4696,4696],[4698,4701],[4704,4744],[4746,4749],[4752,4784],[4786,4789],[4792,4798],[4800,4800],[4802,4805],[4808,4822],[4824,4880],[4882,4885],[4888,4954],[4969,4977],[4992,5007],[5024,5108],[5121,5740],[5743,5750],[5761,5786],[5792,5866],[5870,5872],[5888,5900],[5902,5905],[5920,5937],[5952,5969],[5984,5996],[5998,6000],[6016,6067],[6103,6103],[6108,6108],[6112,6121],[6160,6169],[6176,6263],[6272,6312],[6314,6314],[6400,6428],[6470,6509],[6512,6516],[6528,6569],[6593,6599],[6608,6617],[6656,6678],[6917,6963],[6981,6987],[6992,7001],[7043,7072],[7086,7097],[7168,7203],[7232,7241],[7245,7293],[7424,7615],[7680,7957],[7960,7965],[7968,8005],[8008,8013],[8016,8023],[8025,8025],[8027,8027],[8029,8029],[8031,8061],[8064,8116],[8118,8124],[8126,8126],[8130,8132],[8134,8140],[8144,8147],[8150,8155],[8160,8172],[8178,8180],[8182,8188],[8304,8313],[8319,8329],[8336,8340],[8450,8450],[8455,8455],[8458,8467],[8469,8469],[8473,8477],[8484,8484],[8486,8486],[8488,8488],[8490,8493],[8495,8505],[8508,8511],[8517,8521],[8526,8526],[8544,8584],[11264,11310],[11312,11358],[11360,11375],[11377,11389],[11392,11492],[11520,11557],[11568,11621],[11631,11631],[11648,11670],[11680,11686],[11688,11694],[11696,11702],[11704,11710],[11712,11718],[11720,11726],[11728,11734],[11736,11742],[12293,12295],[12321,12329],[12344,12348],[12353,12438],[12449,12538],[12549,12589],[12593,12686],[12704,12727],[13312,19893],[19968,40899],[40960,42124],[42240,42508],[42512,42539],[42560,42591],[42594,42606],[42624,42647],[42786,42887],[42891,42892],[43003,43009],[43011,43013],[43015,43018],[43020,43042],[43072,43123],[43138,43187],[43216,43225],[43264,43301],[43312,43334],[43520,43560],[43584,43586],[43588,43595],[43600,43609],[44032,55203],[63744,64045],[64048,64106],[64112,64217],[64256,64262],[64275,64279],[64285,64285],[64287,64296],[64298,64310],[64312,64316],[64318,64318],[64320,64321],[64323,64324],[64326,64433],[64467,64829],[64848,64911],[64914,64967],[65008,65019],[65136,65140],[65142,65276],[65296,65305],[65313,65338],[65345,65370],[65440,65470],[65474,65479],[65482,65487],[65490,65495],[65498,65500],[65536,65547],[65549,65574],[65576,65594],[65596,65597],[65599,65613],[65616,65629],[65664,65786],[65856,65908],[66176,66204],[66208,66256],[66304,66334],[66352,66378],[66432,66461],[66464,66499],[66504,66511],[66513,66517],[66560,66717],[66720,66729],[67584,67589],[67592,67592],[67594,67637],[67639,67640],[67644,67644],[67647,67647],[67840,67861],[67872,67897],[68096,68099],[68101,68102],[68108,68115],[68117,68119],[68121,68147],[73728,74606],[74752,74850],[119808,119892],[119894,119964],[119966,119967],[119970,119970],[119973,119974],[119977,119980],[119982,119993],[119995,119995],[119997,120003],[120005,120069],[120071,120074],[120077,120084],[120086,120092],[120094,120121],[120123,120126],[120128,120132],[120134,120134],[120138,120144],[120146,120485],[120488,120512],[120514,120538],[120540,120570],[120572,120596],[120598,120628],[120630,120654],[120656,120686],[120688,120712],[120714,120744],[120746,120770],[120772,120779],[120782,120831],[131072,173782],[194560,195101]],"native-hex":[[48,57],[65,70],[97,102],[1632,1641],[1776,1785],[2406,2415],[2534,2543],[2662,2671],[2790,2799],[2918,2927],[3046,3055],[3174,3183],[3302,3311],[3430,3439],[3664,3673],[3792,3801],[3872,3881],[4160,4169],[4240,4249],[4969,4977],[6112,6121],[6160,6169],[6470,6479],[6608,6617],[6992,7001],[7088,7097],[7232,7241],[7248,7257],[8304,8313],[8320,8329],[42528,42537],[43216,43225],[43264,43273],[43600,43609],[65296,65305],[65313,65318],[65345,65350],[66720,66729],[120782,120831]],"native-iso646":[[33,34],[37,63],[65,90],[95,95],[97,122]]};
  const kinds=['suppression','filter','compression','offset','range','truncation','length','character-template','search-replace','vbscript','serialization','prefix-suffix'];
  const regexLiteral=text=>String(text).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  function compileNativeCondition(expression){
    const input=String(expression||'');if(input.length>4096)throw Error('Native condition exceeds supported size');let pos=0,depth=0;
    const tokens=[];while(pos<input.length){if(/\s/.test(input[pos])){pos++;continue;}const match=/^(?:\[[^\]\r\n]+\]|'(?:''|[^'])*'|<>|=|\(|\)|[A-Za-z]+)/.exec(input.slice(pos));if(!match)throw Error('Unsupported native condition token at '+pos);tokens.push(match[0]);pos+=match[0].length;if(tokens.length>256)throw Error('Native condition exceeds supported complexity');}
    pos=0;const peek=word=>tokens[pos]?.toLowerCase()===word,take=word=>{if(!peek(word))throw Error('Expected '+word+' in native condition');return tokens[pos++];};
    function reference(){const token=tokens[pos++];if(!token||token[0]!=='[')throw Error('Native condition requires a source reference');return token.slice(1,-1);}
    function primary(){if(++depth>32)throw Error('Native condition exceeds supported depth');let node;
      if(peek('(')){pos++;node=expressionNode();take(')');}
      else if(['isfalse','istrue','isnullorempty'].includes(tokens[pos]?.toLowerCase())){const operator=tokens[pos++].toLowerCase();take('(');node={operator,source:reference()};take(')');}
      else{const source=reference();if(peek('is')){pos++;const negate=peek('not');if(negate)pos++;take('null');node={operator:negate?'not-null':'null',source};}
        else{const operator=tokens[pos++];if(!['=','<>'].includes(operator))throw Error('Unsupported native condition comparison');const literal=tokens[pos++];if(!literal?.startsWith("'")||/[^\x20-\x7e]/.test(literal))throw Error('Native comparison requires an observed ASCII string literal');node={operator,source,value:literal.slice(1,-1).replace(/''/g,"'")};}}
      depth--;return node;
    }
    function negation(){if(peek('not')){pos++;return{operator:'not',child:negation()};}return primary();}
    function expressionNode(){let node=negation();while(peek('or')){pos++;node={operator:'or',left:node,right:negation()};}return node;}
    const result=expressionNode();if(pos!==tokens.length)throw Error('Unsupported native condition operator');return result;
  }
  // Suppression dialog (BarTender style): do not suppress / previous empty / next empty / a data source meets a condition / an expression is true.
  // Every value is a cell with the text that is seen and its two forms (see source-types.js). context.forms gives them when the label or the record has some.
  const forms=(cell,value)=>cell?.()??Types.ruleCell(value);
  function suppressionValue(source,own,context){
    if(source==='@previousDataSource')return forms(context.forms?.previous,context.previousText);
    if(source==='@nextDataSource')return forms(context.forms?.next,context.nextText);
    return source?namedValue(source,context):own();
  }
  function namedValue(source,context){
    if(context.forms)return context.forms.named(source);
    if(context.getNamedValue)return Types.ruleCell(context.getNamedValue(source));
    if(Object.prototype.hasOwnProperty.call(context.namedValues||{},source))return Types.ruleCell(context.namedValues[source]);
    throw Error('Suppression source is unavailable: '+source);
  }
  const suppressionNumber=value=>/^\s*[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?\s*$/i.test(String(value))?Number(value):NaN;
  const upper=text=>text.toUpperCase();
  function suppressionCompare(operator,cell,expected){
    const want=String(expected??''),order=()=>Types.cellOrder(want,cell,suppressionNumber)??cell.was.localeCompare(want,undefined,{sensitivity:'base'}),either=test=>test(upper(cell.was))||test(upper(cell.also));
    const equal=()=>{const numbers=Types.cellNumbers(want,cell,suppressionNumber);return Types.sameCell(want,cell.was,cell.also,upper)||!!numbers&&numbers[0]===numbers[1];};
    switch(operator){
      case 'is-empty':return cell.text==='';case 'is-not-empty':return cell.text!=='';
      case 'equals':return equal();case 'not-equals':return !equal();
      case 'less':return order()<0;case 'less-equal':return order()<=0;case 'greater':return order()>0;case 'greater-equal':return order()>=0;
      case 'contains':return either(text=>text.includes(upper(want)));case 'not-contains':return !either(text=>text.includes(upper(want)));
      case 'starts-with':return either(text=>text.startsWith(upper(want)));case 'ends-with':return either(text=>text.endsWith(upper(want)));
      default:throw Error('Unknown suppression condition: '+operator);
    }
  }
  function suppressionCondition(config,own,context){
    const source=config.source||'@previousDataSource';
    if(source==='@previousDataSource'&&context.previousText===undefined||source==='@nextDataSource'&&context.nextText===undefined)return false;
    return suppressionCompare(config.operator||'is-empty',suppressionValue(source,own,context),config.value);
  }
  // Small expression language: "text", numbers, Value (this data source), [Name] or {{Name}} (a named data source), = <> < <= > >=, And, Or, Not, ( ).
  function suppressionExpression(expression,own,context){
    const source=String(expression||'').trim();if(!source)return false;
    const tokens=[],pattern=/\s*(?:("(?:[^"]|"")*")|(\{\{[^}]+\}\}|\[[^\]]+\])|(<>|<=|>=|=|<|>|\(|\))|([A-Za-z_][A-Za-z0-9_.]*)|([+-]?(?:\d+(?:\.\d*)?|\.\d+)))/y;
    let position=0;while(position<source.length){pattern.lastIndex=position;const match=pattern.exec(source);if(!match||!match[0].trim())throw Error('Unexpected text in the suppression expression near: '+source.slice(position,position+12));position=pattern.lastIndex;
      if(match[1]!=null)tokens.push({type:'value',value:Types.ruleCell(match[1].slice(1,-1).replace(/""/g,'"'))});else if(match[2]!=null)tokens.push({type:'value',value:suppressionValue(match[2].replace(/^\{\{|\}\}$/g,'').replace(/^\[|\]$/g,'').trim(),own,context)});
      else if(match[3]!=null)tokens.push({type:'op',value:match[3]});else if(match[4]!=null){const word=match[4].toLowerCase();if(['and','or','not'].includes(word))tokens.push({type:'op',value:word});else if(word==='value')tokens.push({type:'value',value:own()});else if(word==='true'||word==='false')tokens.push({type:'bool',value:word==='true'});else throw Error('Unknown name in the suppression expression: '+match[4]);}
      else tokens.push({type:'value',value:Types.ruleCell(match[5])});}
    let index=0;const peek=()=>tokens[index],take=()=>tokens[index++],isOp=value=>peek()?.type==='op'&&peek().value===value;
    const truthy=item=>item&&item.type==='bool'?item.value:Boolean(item&&item.value.text.trim()!==''&&!/^false$/i.test(item.value.was));
    function primary(){const item=take();if(!item)throw Error('The suppression expression ends too early');if(item.type==='op'&&item.value==='('){const inner=or();if(!isOp(')'))throw Error('Missing ) in the suppression expression');take();return inner;}if(item.type==='op')throw Error('Unexpected '+item.value+' in the suppression expression');return item;}
    function compare(){const left=primary();const next=peek();if(next?.type==='op'&&['=','<>','<','<=','>','>='].includes(next.value)){take();const right=primary(),map={'=':'equals','<>':'not-equals','<':'less','<=':'less-equal','>':'greater','>=':'greater-equal'},cell=item=>item.type==='bool'?Types.ruleCell(item.value):item.value,[a,b]=[cell(left),cell(right)];
      // 1000 < [qty] is asked as [qty] > 1000, so the side with two forms is the cell.
      const turned=a.was===a.also&&b.was!==b.also,operator=turned?next.value.replace(/^[<>](?!>)/,sign=>sign==='<'?'>':'<'):next.value;return {type:'bool',value:suppressionCompare(map[operator],turned?b:a,(turned?a:b).was)};}return left;}
    function not(){if(isOp('not')){take();return {type:'bool',value:!truthy(not())};}return compare();}
    function and(){let left=not();while(isOp('and')){take();const right=not();left={type:'bool',value:truthy(left)&&truthy(right)};}return left;}
    function or(){let left=and();while(isOp('or')){take();const right=and();left={type:'bool',value:truthy(left)||truthy(right)};}return left;}
    const result=or();if(index<tokens.length)throw Error('Unexpected text at the end of the suppression expression');return truthy(result);
  }
  function nativeCondition(node,context){
    if(node.operator==='not')return !nativeCondition(node.child,context);
    if(node.operator==='or')return nativeCondition(node.left,context)||nativeCondition(node.right,context);
    if(node.source==='@previousDataSource'&&context.previousText===undefined||node.source==='@nextDataSource'&&context.nextText===undefined)return false;
    let value;if(context.forms&&(node.definitionId||!node.source.startsWith('@')))value=node.definitionId?context.forms.source(node.definitionId):context.forms.named(node.source);else if(context.forms)value=suppressionValue(node.source,null,context);else if(node.definitionId&&context.getSourceValue)value=context.getSourceValue(node.definitionId);else if(node.source==='@previousDataSource')value=context.previousText;else if(node.source==='@nextDataSource')value=context.nextText;else if(context.getNamedValue)value=context.getNamedValue(node.source);else if(Object.prototype.hasOwnProperty.call(context.namedValues||{},node.source))value=context.namedValues[node.source];else throw Error('Native condition source is unavailable: '+node.source);
    const cell=context.forms?value:Types.ruleCell(value),raw=cell.was,trimmed=raw.trim();
    switch(node.operator){
      case 'null':return !cell.text.trim();case 'not-null':return !!cell.text.trim();case 'isnullorempty':return cell.text==='';
      case 'isfalse':case 'istrue':{const falseValue=!trimmed||/^false$/i.test(trimmed)||/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(trimmed)&&Number(trimmed)===0;return node.operator==='isfalse'?falseValue:!falseValue;}
      case '=':case '<>':{if(/[^\x00-\x7f]/.test(raw))throw Error('Native condition Unicode comparison requires additional collation evidence');const equal=Types.sameCell(node.value,raw,cell.also,upper);return node.operator==='='?equal:!equal;}
      default:throw Error('Unsupported native condition operator');
    }
  }
  function wildcardPattern(search,deletion){
    if(!search)throw Error('Wildcard search text cannot be empty');
    if(search==='^')return null;
    let pattern='',stars=false;
    for(let index=0;index<search.length;index++){
      const char=search[index];
      if(char==='\\'){
        stars=false;const escaped=search[++index];if(escaped==null)throw Error('Incomplete wildcard escape');
        if(escaped==='x'){const hex=search.slice(index+1,index+3);if(!/^[0-9a-f]{2}$/i.test(hex))throw Error('Invalid wildcard hexadecimal escape');pattern+=regexLiteral(String.fromCharCode(parseInt(hex,16)));index+=2;}
        else pattern+=regexLiteral(escaped);
      }else if(char==='*'){
        if(index===search.length-1)throw Error('A wildcard search cannot end with an unescaped *');
        pattern+=stars?'\\*':'[^\\r\\n]*';stars=true;
      }else{
        stars=false;
        if(char==='?')pattern+='[^\\r\\n]';
        else if(char==='^'&&index===0)pattern+='^';
        else if(char==='$')pattern+=deletion?'(?:\\r\\n|\\r|\\n|(?![\\s\\S]))':'(?=\\r|(?<!\\r)\\n|(?![\\s\\S]))';
        else pattern+=regexLiteral(char);
      }
    }
    return pattern;
  }
  function searchReplace(text,action){
    const operation=action.operation||'replace',syntax=action.syntax||(action.regex?'regex':'literal'),search=String(action.search??'');
    if(!['replace','delete','insert-before','insert-after'].includes(operation))throw Error('Unknown search operation: '+operation);
    if(!['literal','regex','wildcard'].includes(syntax))throw Error('Unknown search syntax: '+syntax);
    let pattern;if(syntax==='wildcard'){pattern=wildcardPattern(search,operation==='delete');if(pattern==null)return text;}
    else if(syntax==='regex')pattern=search;
    else{if(!search)throw Error('Search text cannot be empty');pattern=regexLiteral(search);}
    const flags=(action.all===false?'':'g')+(action.caseSensitive===false?'i':'')+(syntax==='wildcard'?'m':'')+'u',regex=new RegExp(pattern,flags);
    if(operation==='delete')return text.replace(regex,()=> '');
    const insert=String(action.insert??action.replace??'');
    if(operation==='insert-before')return text.replace(regex,match=>insert+match);
    if(operation==='insert-after')return text.replace(regex,match=>match+insert);
    const replacement=String(action.replace??'');return syntax==='regex'?text.replace(regex,replacement):text.replace(regex,()=>replacement);
  }
  function characterTemplate(value,pattern){
    const input=Array.from(String(value)),format=Array.from(String(pattern));let pos=0,out='';
    for(let i=0;i<format.length;i++){
      let token=format[i],suppress=false;if(token==='~'){suppress=true;token=format[++i];}
      let piece='';
      if(token==='?')piece=input[pos++]||'';
      else if(token==='%'||token==='*'){piece=input.slice(pos).join('');pos=input.length;}
      else if(token==='@'){
        const delimiter=format[++i],end=input.indexOf(delimiter,pos),stop=end<0?input.length:end;
        piece=input.slice(pos,stop).join('');pos=stop;
        if(suppress&&format[i+1]==='~'&&format[i+2]==='?'){pos++;i+=2;}
        else if(!suppress&&format[i+1]==='?'){piece+=input[pos++]||'';i++;}
      }else if(token==='\\'){
        const escaped=format[++i];
        if(escaped==='n')piece='\r';else if(escaped==='t')piece='\t';
        else if(escaped==='x'||escaped==='u'){
          const length=escaped==='x'?2:4,hex=format.slice(i+1,i+1+length).join('');if(hex.length!==length||!/^[0-9a-f]+$/i.test(hex))throw Error('Invalid character-template escape');piece=String.fromCharCode(parseInt(hex,16));i+=length;
        }else if(escaped!=null)piece=escaped;else throw Error('Incomplete character-template escape');
      }else piece=token||'';
      if(!suppress)out+=piece;
    }
    return out;
  }
  function applyTransforms(input,configs=[],context={}){
    let result={...input};
    // The value a number or a rule reads at this step, when the text that runs through the steps is not the only form.
    const calculated=index=>result.kind==='text'&&context.forms?.value?context.forms.value(index):result.value;
    function nativeValidation(config,rule,number,severity,original,corrected){
      if(!config.nativeValidation?.[rule])return;
      const message={code:'native-validation',nativeNumber:number,severity,original,corrected,message:({2606:'Character filter removed invalid characters',2602:'Minimum number of characters was not met',2604:'Maximum number of characters was exceeded'})[number]};
      if(context.mode==='print')throw Object.assign(new Error(message.message),message);
      result={...result,validationMessages:[...(result.validationMessages||[]),message]};
    }
    for(const [index,config] of configs.entries()){if(config.enabled===false)continue;let text=result.text;const own=()=>context.forms?.own?.(index)??Types.ruleCell(text);
      switch(config.kind){
        case 'prefix-suffix':text=String(config.prefix||'')+text+String(config.suffix||'');break;
        case 'suppression':{
          if(config.nativeObjectScope&&!context.objectId)break;
          const beside=side=>context[side+'Text']!==undefined&&!forms(context.forms?.[side],context[side+'Text']).text;
          let suppress=config.when==='always'||config.when==='empty'&&!own().text||config.when==='previous-empty'&&beside('previous')||config.when==='next-empty'&&beside('next');
          if(config.mode!==undefined){suppress=config.mode==='previous-empty'?beside('previous'):config.mode==='next-empty'?beside('next'):config.mode==='condition'?suppressionCondition(config,own,context):config.mode==='expression'?suppressionExpression(config.expression,own,context):false;}
          if(config.when==='native-condition')suppress=nativeCondition(config.condition,context);
          if(config.when==='equals'){
            const cell=config.source?namedValue(config.source,context):own();
            suppress=Types.sameCell(String(config.value??''),cell.was,cell.also);
          }
          if(suppress)return {...result,value:'',text:'',...(result.hriText!=null?{hriText:''}:{}),...(result.bytes?{bytes:[]}:{}),suppressed:true};break;
        }
        case 'filter':{
          const basic={digits:/^[0-9]$/,'native-digits':/^\p{Nd}$/u,'native-alphanumeric':/^[\p{L}\p{Nd}]$/u,'native-hex':/^[\p{Nd}a-fA-F]$/u,currency:/^[$0-9,.¢]$/,hex:/^[0-9a-fA-F]$/,'ascii-letters':/^[a-zA-Z]$/,'ascii-alphanumeric':/^[0-9a-zA-Z]$/,iso646:/^[%&'()*+,\-./0-9:;<=>?!"A-Z_a-z]$/};
          let valid;if(Object.prototype.hasOwnProperty.call(nativeFilterRanges,config.mode))valid=char=>{const code=char.codePointAt(0);return nativeFilterRanges[config.mode].some(([low,high])=>code>=low&&code<=high);};else if(config.mode==='all')valid=()=>true;else if(Object.prototype.hasOwnProperty.call(basic,config.mode))valid=char=>basic[config.mode].test(char);else if(config.mode==='letters')valid=char=>/^\p{L}$/u.test(char);else if(config.mode==='alphanumeric')valid=char=>/^[\p{L}\p{N}]$/u.test(char);else if(config.mode==='custom'){const allowed=new Set(Array.from(config.characters||''));valid=char=>allowed.has(char);}else throw Error('Unknown character filter');
          const chars=Array.from(text),filtered=chars.filter(valid);if(filtered.length!==chars.length&&config.removeInvalid===false)throw Error('Data contains invalid characters');text=filtered.join('');
          if(filtered.length!==chars.length)nativeValidation(config,'filter',2606,'warning',chars.join(''),text);
          if(config.case==='native-upper')text=Array.from(text,char=>{const code=char.codePointAt(0);if(code===0||code>=0xd800&&code<=0xdfff)throw Error('Unsupported native uppercase input: NUL or unpaired surrogate');return nativeUppercase[code.toString(16)]??char;}).join('');
          if(config.case==='upper')text=text.toUpperCase();if(config.case==='lower')text=text.toLowerCase();break;
        }
        case 'truncation':{
          if(config.trim)text=text.trim();if(config.trimStart)text=text.trimStart();if(config.trimEnd)text=text.trimEnd();
          const chars=Array.from(text),start=Number(config.start||0),length=config.length==null?chars.length:Number(config.length);
          if(!Number.isInteger(start)||start<0||!Number.isInteger(length)||length<0)throw Error('Truncation requires nonnegative character counts');let kept=chars.slice(start,start+length);
          for(const key of ['discardLeft','discardRight','keepLeft','keepRight'])if(config[key]!=null){const count=Number(config[key]);if(!Number.isInteger(count)||count<0)throw Error('Truncation requires nonnegative character counts');if(key==='discardLeft')kept=kept.slice(count);if(key==='discardRight')kept=kept.slice(0,Math.max(0,kept.length-count));if(key==='keepLeft')kept=kept.slice(0,count);if(key==='keepRight')kept=count===0?[]:kept.slice(-count);}
          text=kept.join('');break;
        }
        case 'length':{
          let chars=Array.from(text);const minimum=Number(config.minimum||0),maximum=config.maximum==null?Infinity:Number(config.maximum);
          if(!Number.isInteger(minimum)||minimum<0||maximum<minimum)throw Error('Invalid character count range');
          if(chars.length<minimum){if(config.pad&&Array.from(config.pad).length===1){const original=text,padding=config.pad.repeat(minimum-chars.length);text=config.padSide==='right'?text+padding:padding+text;nativeValidation(config,'minimum',2602,'warning',original,text);}else throw Error('Data is below the minimum number of characters');}
          chars=Array.from(text);if(chars.length>maximum){if(config.truncate){const original=text;text=chars.slice(0,maximum).join('');nativeValidation(config,'maximum',2604,'error',original,text);}else throw Error('Data exceeds the maximum number of characters');}break;
        }
        case 'search-replace':{
          for(const action of config.actions||[])text=searchReplace(text,action);break;
        }
        case 'character-template':{
          const formatted=characterTemplate(text,config.pattern||'');if(context.barcode){result.hriText=formatted;continue;}text=formatted;break;
        }
        case 'offset':{
          const mode=config.offsetSource||'constant';if(mode!=='constant'&&!context.getOffsetValue)throw Error('Offset source is unavailable: '+mode);
          const given=mode==='constant'?config.amount??0:context.getOffsetValue(mode,config.source);let amount;try{amount=Types.numeric(given,{});}catch(_){throw Error('Offset amount is not a number');}
          if(result.kind==='date'||result.kind==='time'){
            const date=new Date(result.value),unit=config.unit||'days';
            const factors={milliseconds:1,seconds:1000,minutes:60000,hours:3600000,days:86400000,weeks:604800000};
            if(unit==='months')date.setUTCMonth(date.getUTCMonth()+amount);else if(unit==='years')date.setUTCFullYear(date.getUTCFullYear()+amount);else if(factors[unit])date.setTime(date.getTime()+amount*factors[unit]);else throw Error('Unknown time offset unit');
            result=Types.parseAndFormat(date,{kind:result.kind,...context.typeConfig},context);continue;
          }
          const value=Types.numeric(calculated(index),{})+amount;result=Types.parseAndFormat(value,{kind:result.kind==='text'?'number':result.kind,...context.typeConfig},context);continue;
        }
        case 'range':{
          const date=result.kind==='date'||result.kind==='time',number=date?new Date(result.value).getTime():Types.numeric(calculated(index),{});
          const bound=value=>date?new Date(Types.parseAndFormat(value,{kind:result.kind,timeZone:context.typeConfig?.timeZone},context).value).getTime():Types.numeric(value,{});
          // An empty limit is no limit.
          const limit=(name,value,none)=>{if((value??'')==='')return none;try{return bound(value);}catch(_){throw Error('Range Checking: '+name+' is not a '+(date?'date or time':'number'));}};
          const minimum=limit('Minimum',config.minimum,-Infinity),maximum=limit('Maximum',config.maximum,Infinity);
          if(minimum>maximum)throw Error('The minimum range bound exceeds the maximum');
          if(number<minimum||number>maximum)throw Error('Data is outside the allowed range');break;
        }
        case 'serialization':case 'compression':case 'vbscript':{
          const resolved=context.transformInputs?.[config.id||config.kind];
          // Editing and preview show the value without the printer counter (no print job is running); printing still needs the prepared input.
          if(resolved===undefined){if(context.mode==='print')throw Error('Transform requires prepared input: '+config.kind);continue;}
          result={...resolved};continue;
        }
        default:throw Error('Unknown transform: '+config.kind);
      }
      if(result.bytes&&text!==result.text){
        const bytes=Array.from(text,char=>char.codePointAt(0));if(bytes.some(byte=>byte>255))throw Error('Binary transform produced a character outside the byte range');
        result={...result,text,value:bytes,bytes};
      }else result={...result,text,value:text};
    }
    return result;
  }
  // The structure of an expression for the Tree View of the Suppression dialog: {type:'and'|'or'|'not'|'compare'|'value'|'ref'|'text'|'number'|'bool',...}.
  function suppressionExpressionTree(expression){
    const source=String(expression||'').trim();if(!source)return null;
    const tokens=[],pattern=/\s*(?:("(?:[^"]|"")*")|(\{\{[^}]+\}\}|\[[^\]]+\])|(<>|<=|>=|=|<|>|\(|\))|([A-Za-z_][A-Za-z0-9_.]*)|([+-]?(?:\d+(?:\.\d*)?|\.\d+)))/y;
    let position=0;while(position<source.length){pattern.lastIndex=position;const match=pattern.exec(source);if(!match||!match[0].trim())throw Error('Unexpected text in the expression near: '+source.slice(position,position+12));position=pattern.lastIndex;
      if(match[1]!=null)tokens.push({kind:'text',value:match[1].slice(1,-1).replace(/""/g,'"')});else if(match[2]!=null)tokens.push({kind:'ref',value:match[2].replace(/^\{\{|\}\}$/g,'').replace(/^\[|\]$/g,'').trim()});
      else if(match[3]!=null)tokens.push({kind:'op',value:match[3]});else if(match[4]!=null){const word=match[4].toLowerCase();if(['and','or','not'].includes(word))tokens.push({kind:'op',value:word});else if(word==='value')tokens.push({kind:'value'});else if(word==='true'||word==='false')tokens.push({kind:'bool',value:word==='true'});else throw Error('Unknown name in the expression: '+match[4]);}
      else tokens.push({kind:'number',value:match[5]});}
    let index=0;const peek=()=>tokens[index],take=()=>tokens[index++],isOp=value=>peek()?.kind==='op'&&peek().value===value;
    function primary(){const item=take();if(!item)throw Error('The expression ends too early');if(item.kind==='op'&&item.value==='('){const inner=or();if(!isOp(')'))throw Error('Missing )');take();return inner;}if(item.kind==='op')throw Error('Unexpected '+item.value);return {type:item.kind,value:item.value};}
    function compare(){const left=primary();const next=peek();if(next?.kind==='op'&&['=','<>','<','<=','>','>='].includes(next.value)){take();return {type:'compare',operator:next.value,left,right:primary()};}return left;}
    function not(){if(isOp('not')){take();return {type:'not',child:not()};}return compare();}
    function and(){let left=not();while(isOp('and')){take();left={type:'and',left,right:not()};}return left;}
    function or(){let left=and();while(isOp('or')){take();left={type:'or',left,right:and()};}return left;}
    const tree=or();if(index<tokens.length)throw Error('Unexpected text at the end of the expression');return tree;
  }
  // One sentence per transform for the summary box next to its configure button, in the wording of the BarTender dialogs.
  const conditionText={'is-empty':'is empty','is-not-empty':'is not empty','equals':'equals','not-equals':'does not equal','less':'is less than','less-equal':'is less than or equals','greater':'is greater than','greater-equal':'is greater than or equals','contains':'contains','not-contains':'does not contain','starts-with':'starts with','ends-with':'ends with'};
  const methodText={auto:'Automatic (from the data)',numeric:'Numeric',alphabetic:'Alphabetic',alphanumeric:'Alphanumeric',hex:'Hexadecimal',custom:'Custom sequence'};
  function describeTransform(config){
    if(!config||config.enabled===false)return '<None>';
    const quote=value=>'"'+String(value)+'"';
    switch(config.kind){
      case 'suppression':{
        const mode=config.mode??(config.when==='previous-empty'||config.when==='next-empty'?config.when:config.when==='equals'?'condition':config.when==='empty'||config.when==='always'?'expression':'none');
        if(mode==='none')return '<None>';
        if(mode==='previous-empty')return 'Suppress when previous data source is empty';
        if(mode==='next-empty')return 'Suppress when next data source is empty';
        if(mode==='condition'){const source=config.source==='@nextDataSource'?'next data source':!config.source||config.source==='@previousDataSource'?'previous data source':config.source,operator=config.operator||(config.when==='equals'?'equals':'is-empty');return 'Suppress when '+source+' '+(conditionText[operator]||operator)+(['is-empty','is-not-empty'].includes(operator)?'':' '+quote(config.value??''));}
        return 'Suppress when '+(config.expression?config.expression:'the expression is true');
      }
      case 'serialization':{
        const step=config.step??1,interval=config.interval??1,parts=['Increment by '+step+' every '+interval+' serial number(s)'];
        parts.push(methodText[config.method||'auto']||String(config.method));
        if(config.rollover!=null&&config.rollover!=='')parts.push('rolls over after '+config.rollover+' to '+(config.resetValue??config.start??1));
        if(config.digits)parts.push(config.digits+' digits');
        if(config.scope&&config.scope!=='copy')parts.push('per '+config.scope);
        return parts.join(', ');
      }
      case 'prefix-suffix':return config.prefix||config.suffix?[config.prefix?'Prefix '+quote(config.prefix):'',config.suffix?'Suffix '+quote(config.suffix):''].filter(Boolean).join(', '):'<None>';
      case 'length':{const parts=[];if(Number(config.minimum)>0)parts.push('at least '+config.minimum);if(Number(config.maximum)>0)parts.push('at most '+config.maximum);return parts.length?'Data must have '+parts.join(' and ')+' characters':'<None>';}
      case 'truncation':{
        const parts=[];if(config.trimStart)parts.push('trim spaces on left');if(config.trimEnd)parts.push('trim spaces on right');
        if(config.discardLeft!=null)parts.push('discard '+config.discardLeft+' on left');if(config.discardRight!=null)parts.push('discard '+config.discardRight+' on right');
        if(config.keepLeft!=null)parts.push('keep '+config.keepLeft+' on left');if(config.keepRight!=null)parts.push('keep '+config.keepRight+' on right');
        if(config.trim||config.start!=null||config.length!=null)parts.push('existing settings');
        return parts.length?parts[0][0].toUpperCase()+parts.join('; ').slice(1):'<None>';
      }
      case 'search-replace':{const count=(config.actions||[]).length;return count?count+' search and replace action(s)':'<None>';}
      case 'character-template':return config.pattern?'Template '+quote(config.pattern):'<None>';
      default:return null;
    }
  }
  return {kinds,applyTransforms,characterTemplate,compileNativeCondition,describeTransform,suppressionExpressionTree};
});
