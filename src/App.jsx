import { useState } from 'react'
import LiquidDistortion from './components/LiquidDistortion'
import logo from './assets/olfacy-logo.svg'
import heroPortrait from './assets/hero-portrait.jpg'
import avatar1 from './assets/avatars/avatar-1.jpg'
import avatar2 from './assets/avatars/avatar-2.jpg'
import avatar3 from './assets/avatars/avatar-3.jpg'
import avatar4 from './assets/avatars/avatar-4.jpg'

const WAITING_COUNT = '1,240+'
const AVATARS = [avatar1, avatar2, avatar3, avatar4]

function App() {
  const [email, setEmail] = useState('')
  const [submitted, setSubmitted] = useState(false)

  function handleSubmit(e) {
    e.preventDefault()
    if (!email.trim()) return
    setSubmitted(true)
  }

  return (
    <main className="flex min-h-[100svh] w-full flex-col-reverse bg-black split:flex-row">
      <section className="flex min-w-0 flex-1 flex-col justify-between px-6 pt-10 md:pt-8 pb-7 split:basis-1/2 split:px-[clamp(28px,5vw,88px)] split:pt-14 split:pb-8">
        <img src={logo} alt="Olfacy" className="md:h-10 h-6 w-auto self-start" />

        <div className="my-auto flex w-full min-w-0 flex-col items-start gap-6 py-9 split:gap-7 split:py-12">
          <span className="[font-feature-settings:'blwf'_on,'cv03'_on,'cv04'_on,'cv09'_on,'cv11'_on] inline-flex items-center gap-2.5 rounded-full border border-white/[14%] bg-white/[4%] px-[6px] py-[3px] font-geist text-xs font-normal not-italic tracking-[0.01em] text-white uppercase">
            COMING SOON <span className="text-gold">✦</span> <span className='opacity-55 '>JOIN THE FIRST DROP</span> 
          </span>

          <h1 className="m-0 font-serif text-[clamp(32px,4.4vw,64px)] md:text-[clamp(38px,4.6vw,64px)] leading-[1.08] font-light tracking-[-0.02em] text-cream">
            Where every
            <br />
            scent has a <span className="text-gold ">story.</span>
          </h1>
          <div className="flex w-full min-w-0 flex-wrap items-center gap-x-[14px] gap-y-[10px]">
            <div className="flex shrink-0">
              {AVATARS.map((src) => (
                <img
                  key={src}
                  src={src}
                  alt=""
                  className="-ml-[10px] h-[30px] w-[30px] rounded-full border-2 border-ink bg-white/[4%] object-cover first:ml-0"
                />
              ))}
            </div>
            <p className="text-[11px] font-extralight tracking-[0.06em] text-white">
              {WAITING_COUNT} <span className='opacity-75 text-[11px]'>FRAGRANCE LOVERS ARE WAITING</span> 
            </p>
          </div>
        </div>

        <footer className="border-t border-white/[14%] pt-6">
          <p className="m-0 font-sans text-xs text-muted">© 2026 Olfacy</p>
        </footer>
      </section>

      <section
        className="h-[60vh] min-h-[280px] min-w-0 grow-0 shrink-0 split:h-auto split:min-h-0 split:flex-1 split:basis-1/2"
        aria-label="Olfacy fragrance"
      >
        <LiquidDistortion
          src={heroPortrait}
          alt="Olfacy fragrance"
          intensity={0.35}
          hoverIntensity={0.7}
          clickIntensity={1}
          speed={0.8}
          frequency={3}
        />
      </section>
    </main>
  )
}

export default App
