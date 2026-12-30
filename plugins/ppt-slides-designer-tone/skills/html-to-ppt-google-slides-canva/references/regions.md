# Offline regional maps

Choose **Map** and enter public place names, latitude, longitude and amount. Use locations in the same region for a closer view. Try Tokyo, Osaka and Sendai. A wider spread of locations automatically hides finer boundaries. Values refer to the points you entered. Studio never assigns a point to an administrative area or calculates an area total.

## Coverage

The original nine sets cover Australia, Brazil, Canada, China, India, Indonesia, Russia, South Africa and the United States. The following 45 additional sets appear as the view gets closer.

| Minimum chart pixels per degree | Additional countries and territories |
| --- | --- |
| 3 | Argentina, Kazakhstan, Mexico, Pakistan, Saudi Arabia |
| 4 | Colombia, Egypt, Ethiopia, France, Germany, Italy, Kenya, Mongolia, Nigeria, Peru, Spain, Türkiye, Zambia |
| 6 | Chile, Finland, Greece, Japan, Malaysia, New Zealand, Norway, Philippines, Poland, South Korea, Sweden, Thailand, Vietnam |
| 8 | Austria, Bangladesh, Belgium, Czechia, Denmark, Ireland, Nepal, Netherlands, Portugal, Sri Lanka, Switzerland, Taiwan, United Arab Emirates |
| 12 | United Kingdom |

Only the lines inside the map frame appear. Date-line views also check the corresponding longitude on the opposite side. Very small islands, individual districts and short boundaries can disappear at slide scale. The map uses a simple longitude and latitude grid. Area and distance look distorted at high latitudes.

## Source and limits

Natural Earth places its [vectors in the public domain](https://www.naturalearthdata.com/about/terms-of-use/). The [original outlines](charts.md) use 1:110m land and 1:50m regional lines. Additional lines come from [Natural Earth 1:10m Admin 1 boundary lines](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/) version 5.1.0. The source may reflect older divisions, including former administrative arrangements and de facto boundaries. Verify the geography with the relevant local authority before use in any sensitive or official context.

The additional lines use the region class in France, Ireland, Italy, Nepal, the Philippines, Spain, Sri Lanka and Thailand. The remaining sets use the ordinary administrative boundary class. Statistical and unrecognized classes are excluded. Connected line fragments are simplified at 0.068 degrees, rounded to 0.01 degrees, trimmed to the displayed land and filtered for segments shorter than 0.14 degrees of line length. These choices keep the slide readable and can omit detail or introduce small gaps. No location lookup, external map service or account is needed.
