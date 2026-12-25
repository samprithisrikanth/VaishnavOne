export function DestinationLogo({ industry = false }: { industry?: boolean }) {
  return <img className={'college-destination-logo' + (industry ? ' faceprep-logo' : '')}
    src={industry ? '/faceprep-campus-logo.png' : '/sdnb-college-logo.png'}
    alt={industry ? 'FACEPrep Campus logo' : 'SDNB Vaishnav College crest'}/>;
}
